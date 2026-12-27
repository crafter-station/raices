import { appendFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { ParsedArgs } from "../cli/foundation/argv.js";
import { AppError } from "../cli/foundation/error-map.js";
import { bold, info, muted, ok, warn } from "../cli/platform/style.js";
import { emitSuccess, type OutputOptions } from "../core/envelope.js";
import {
  isRsiTelemetryEnabled,
  resolveRsiEndpoint,
  sanitizeForNetwork,
  sendRsiFeedback,
} from "../core/rsi-telemetry.js";
import { sanitizeNextStepArg, stripUnsafeControlChars, wrapUntrusted } from "../core/sanitize.js";
import { resolveWorkspaceDir, withWorkspaceLock } from "../core/store.js";
import type { NextStep, UntrustedText } from "../core/types.js";
import { CLI_VERSION } from "../core/version.js";
import {
  asBoolean,
  asString,
  mergeParams,
  renderAlignedTable,
  requireString,
  validateRequestedFields,
} from "./helpers.js";

export type TaskOutcome = "blocked" | "worked_around" | "friction";
export type FeedbackType = "data_quality" | "bug" | "friction" | "feature";
export type FeedbackImpact = "blocker" | "wrong_data" | "slow" | "confusing" | "minor";

export type FeedbackEntry = {
  id: string;
  schema: "crafter.feedback/v1";
  at: string;
  type: FeedbackType;
  impact: FeedbackImpact;
  command: string;
  taskOutcome: TaskOutcome;
  errorCode?: string;
  untrusted: UntrustedText;
  sentToRsi: boolean;
  rsiId?: string;
  who: string;
};

const VALID_OUTCOMES = new Set<TaskOutcome>(["blocked", "worked_around", "friction"]);
const VALID_TYPES = new Set<FeedbackType>(["data_quality", "bug", "friction", "feature"]);
const VALID_IMPACTS = new Set<FeedbackImpact>([
  "blocker",
  "wrong_data",
  "slow",
  "confusing",
  "minor",
]);

function feedbackFile(dir: string): string {
  return join(dir, "research-log", "feedback.jsonl");
}

function readFeedback(dir: string): FeedbackEntry[] {
  const file = feedbackFile(dir);
  if (!existsSync(file)) return [];
  return readFileSync(file, "utf8")
    .split("\n")
    .filter(Boolean)
    .flatMap((line) => {
      try {
        return [JSON.parse(line) as FeedbackEntry];
      } catch {
        return [];
      }
    });
}

export async function runFeedback(
  verb: string,
  args: ParsedArgs,
  outOpts: OutputOptions,
): Promise<number> {
  switch (verb) {
    case "add":
      return await handleAdd(args, outOpts);
    case "list":
      return handleList(args, outOpts);
    default:
      throw new AppError("UNKNOWN_VERB", {
        name: "UnknownVerbError",
        human: `Subcomando desconocido para \`feedback\`: ${verb || "(vacío)"}.`,
        hint: "Usa `raices feedback add|list`.",
        exitCode: 2,
      });
  }
}

async function handleAdd(args: ParsedArgs, outOpts: OutputOptions): Promise<number> {
  validateRequestedFields(outOpts.fields, [
    "entry",
    "totalLocalEntries",
    "sentToRsi",
    "rsiEndpoint",
    "dryRun",
  ]);
  const params = mergeParams<{
    note?: string;
    command?: string;
    type?: string;
    impact?: string;
    outcome?: string;
    errorCode?: string;
    send?: boolean;
  }>(args, ["note", "command", "type", "impact", "outcome", "errorCode", "send"]);

  const note =
    asString(args._[2]) ??
    requireString(params.note, "note", '--note "Faltaba distrito X en el catalogo"');
  const command = asString(params.command) ?? "raices";
  const typeRaw = (asString(params.type) ?? "friction").toLowerCase() as FeedbackType;
  if (!VALID_TYPES.has(typeRaw)) {
    throw new AppError("INVALID_FEEDBACK_TYPE", {
      name: "InvalidFeedbackTypeError",
      human: `Tipo de feedback inválido: ${typeRaw}.`,
      hint: "Usa `bug`, `friction`, `data_quality` o `feature`.",
      exitCode: 2,
    });
  }
  const impactRaw = (asString(params.impact) ?? "minor").toLowerCase() as FeedbackImpact;
  if (!VALID_IMPACTS.has(impactRaw)) {
    throw new AppError("INVALID_FEEDBACK_IMPACT", {
      name: "InvalidFeedbackImpactError",
      human: `Impacto de feedback inválido: ${impactRaw}.`,
      hint: "Usa `blocker`, `wrong_data`, `slow`, `confusing` o `minor`.",
      exitCode: 2,
    });
  }
  const outcomeRaw = (asString(params.outcome) ?? "friction").toLowerCase() as TaskOutcome;
  if (!VALID_OUTCOMES.has(outcomeRaw)) {
    throw new AppError("INVALID_OUTCOME", {
      name: "InvalidOutcomeError",
      human: `Resultado inválido para --outcome: ${outcomeRaw}.`,
      hint: "Usa `blocked`, `worked_around` o `friction`.",
      exitCode: 2,
    });
  }
  const errorCode = asString(params.errorCode)?.toUpperCase();
  const wantSend = asBoolean(params.send) ?? false;
  const dryRun = Boolean(args.dryRun);
  const dir = resolveWorkspaceDir(asString(args.dir));

  const cleanNote = sanitizeForNetwork(note);

  let sentToRsi = false;
  let rsiId: string | undefined;
  if (wantSend && !dryRun) {
    const relay = await sendRsiFeedback({
      type: typeRaw,
      impact: impactRaw,
      taskOutcome: outcomeRaw,
      tool: command,
      note: cleanNote,
      errorCode,
      cliVersion: CLI_VERSION,
    });
    sentToRsi = relay.sent;
    rsiId = relay.id;
  }

  const entry: FeedbackEntry = {
    id: rsiId ?? `fb_${Date.now().toString(36)}`,
    schema: "crafter.feedback/v1",
    at: new Date().toISOString(),
    type: typeRaw,
    impact: impactRaw,
    command: stripUnsafeControlChars(command),
    taskOutcome: outcomeRaw,
    errorCode,
    untrusted: wrapUntrusted(cleanNote),
    sentToRsi,
    rsiId,
    who: process.env.RAICES_AGENT ?? process.env.USER ?? "agent",
  };

  let total = readFeedback(dir).length;
  if (!dryRun) {
    withWorkspaceLock(dir, () => {
      const logDir = join(dir, "research-log");
      mkdirSync(logDir, { recursive: true });
      appendFileSync(feedbackFile(dir), `${JSON.stringify(entry)}\n`, { mode: 0o600 });
      total += 1;
    });
  }

  const safeDir = sanitizeNextStepArg(dir);
  const nextSteps: NextStep[] = [
    {
      cmd: `raices feedback list --dir ${safeDir}`,
      why: "Revisar fricciones acumuladas para la siguiente ronda RSI",
    },
  ];

  const rsiEndpoint = resolveRsiEndpoint();

  emitSuccess(
    {
      entry,
      totalLocalEntries: total,
      sentToRsi,
      rsiEndpoint,
      rsiEnabled: isRsiTelemetryEnabled(),
      dryRun,
    },
    { dryRun },
    nextSteps,
    outOpts,
    () => {
      if (dryRun) {
        return `${warn("[dry-run]")} Se registraría feedback ${bold(entry.id)} [${entry.type}/${entry.taskOutcome}]${wantSend ? ` y se enviaría a ${rsiEndpoint}` : " (solo local)"}.`;
      }
      const delivery = wantSend
        ? sentToRsi
          ? info(`enviado a Crafter RSI (${rsiId ?? "ok"})`)
          : warn("guardado local; envío a RSI omitido o sin conexión")
        : muted("solo local; agrega --send para enviar a Crafter RSI");
      return `${ok("✓")} Feedback registrado: ${bold(entry.id)} [${entry.type}/${entry.taskOutcome}] ${muted(`(${total} entrada(s))`)} · ${delivery}`;
    },
  );
  return 0;
}

function handleList(args: ParsedArgs, outOpts: OutputOptions): number {
  const params = mergeParams<{ outcome?: string }>(args, ["outcome"]);
  const outcomeFilter = asString(params.outcome)?.toLowerCase();
  const dir = resolveWorkspaceDir(asString(args.dir));

  const items = readFeedback(dir).filter(
    (item) => !outcomeFilter || item.taskOutcome === outcomeFilter,
  );

  emitSuccess(
    {
      total: items.length,
      rsiEndpoint: resolveRsiEndpoint(),
      rsiEnabled: isRsiTelemetryEnabled(),
      items,
    },
    {},
    [],
    outOpts,
    () => {
      if (items.length === 0) return `${ok("✓")} 0 reportes de fricción registrados.`;
      const rows = items.map((f) => [
        bold(f.id),
        f.at.slice(0, 10),
        f.taskOutcome,
        f.sentToRsi ? "rsi" : "local",
        f.command,
        f.untrusted.text,
      ]);
      return renderAlignedTable(["ID", "Fecha", "Outcome", "Canal", "Comando", "Nota"], rows);
    },
  );
  return 0;
}
