import type { ParsedArgs } from "../cli/foundation/argv.js";
import { AppError } from "../cli/foundation/error-map.js";
import { bold, danger, muted, ok, warn } from "../cli/platform/style.js";
import { emitSuccess, type OutputOptions } from "../core/envelope.js";
import {
  redactPii,
  sanitizeNextStepArg,
  stripUnsafeControlChars,
  wrapUntrusted,
} from "../core/sanitize.js";
import {
  appendPageLog,
  appendSearchLog,
  canonicalizeHost,
  canonicalizeScope,
  loadPaceState,
  readPageLog,
  readSearchLog,
  resolveWorkspaceDir,
  savePaceState,
  withWorkspaceLock,
} from "../core/store.js";
import type { NextStep, PageReadEntry, SearchLogEntry } from "../core/types.js";
import {
  asNumber,
  asString,
  mergeParams,
  promptInteractiveConsent,
  requireString,
  validateRequestedFields,
} from "./helpers.js";

const NEGATIVE_PATTERN =
  /^(?:0|no\b|none\b|not[\s_-]*found\b|nothing\b|nada\b|ning[uú]n[oa]?\b|sin\s+(?:resultados?|hallazgos?|coincidencias?|registros?)|0\s+(?:resultados?|hallazgos?|coincidencias?))/i;

function isNegativeResult(result: string, status?: string): boolean {
  if (status === "none") return true;
  if (status === "found" || status === "not_searchable") return false;
  if (result.trim().toLowerCase() === "not_searchable") return false;
  return NEGATIVE_PATTERN.test(result.trim());
}

function yearsCovers(yearsText: string, year: number): boolean {
  const nums = (yearsText.match(/\d{4}/g) ?? []).map((x) => Number.parseInt(x, 10));
  if (nums.length === 0) return false;
  return Math.min(...nums) <= year && year <= Math.max(...nums);
}

export async function runLog(
  verb: string,
  args: ParsedArgs,
  outOpts: OutputOptions,
): Promise<number> {
  switch (verb) {
    case "seen":
      return handleSeen(args, outOpts);
    case "search":
      return handleSearch(args, outOpts);
    case "read":
      return handleRead(args, outOpts);
    case "pace":
      return await handlePace(args, outOpts);
    default:
      throw new AppError("UNKNOWN_VERB", {
        name: "UnknownVerbError",
        human: `Subcomando desconocido para \`log\`: ${verb || "(vacío)"}.`,
        hint: "Usa `raices log seen|search|read|pace`.",
        exitCode: 2,
      });
  }
}

function handleSeen(args: ParsedArgs, outOpts: OutputOptions): number {
  const params = mergeParams<{ place?: string; year?: number }>(args, ["place", "year"]);
  const place = asString(args._[2]) ?? requireString(params.place, "place", '--place "Lima"');
  const year = asNumber(params.year, "year");
  const dir = resolveWorkspaceDir(asString(args.dir));

  const q = place.toLowerCase();
  const searches = readSearchLog(dir).filter(
    (r) => r.place.toLowerCase().includes(q) && (year === undefined || yearsCovers(r.years, year)),
  );
  const pages = readPageLog(dir).filter((r) =>
    `${r.register} ${r.content.text}`.toLowerCase().includes(q),
  );

  const safeDir = sanitizeNextStepArg(dir);
  const nextSteps: NextStep[] = [
    {
      cmd: `raices log search --dir ${safeDir} --place ${sanitizeNextStepArg(place)} --record bautismos --years 1900-1925 --read indice --for Apellido --result hallazgo --coverage "indice completo"`,
      why: "Registrar la siguiente búsqueda al terminarla",
    },
  ];

  emitSuccess(
    { place, year, searchesCount: searches.length, pagesCount: pages.length, searches, pages },
    {},
    nextSteps,
    outOpts,
    () => {
      const lines = [
        `${bold(`Historial para "${place}"`)}${year ? ` (${year})` : ""}: ${searches.length} búsqueda(s), ${pages.length} folio(s) leído(s)`,
      ];
      for (const s of searches) {
        lines.push(
          `  - [${s.at.slice(0, 10)}] ${s.place} · ${s.record} (${s.years}) para ${s.target}: ${bold(s.result)} ${muted(`(cobertura: ${s.coverage}; control: ${s.control ?? "n/a"})`)}`,
        );
      }
      for (const p of pages) {
        lines.push(`  - [folio] ${p.register} p.${p.page}: ${p.content.text}`);
      }
      return lines.join("\n");
    },
  );
  return 0;
}

function handleSearch(args: ParsedArgs, outOpts: OutputOptions): number {
  validateRequestedFields(outOpts.fields, ["entry", "dryRun"]);
  const params = mergeParams<{
    place?: string;
    record?: string;
    years?: string;
    read?: string;
    for?: string;
    result?: string;
    status?: string;
    control?: string;
    coverage?: string;
  }>(args, ["place", "record", "years", "read", "for", "result", "status", "control", "coverage"]);

  const place = requireString(params.place, "place", '--place "Cajamarca"');
  const record = requireString(params.record, "record", '--record "bautismos"');
  const years = requireString(params.years, "years", '--years "1902-1921"');
  const read = requireString(params.read, "read", '--read "indice alfabetico"');
  const target = requireString(params.for, "for", '--for "Apellido"');
  const result = requireString(params.result, "result", '--result "none"');
  const status = asString(params.status)?.toLowerCase();
  if (status && status !== "found" && status !== "none" && status !== "not_searchable") {
    throw new AppError("INVALID_SEARCH_STATUS", {
      name: "InvalidSearchStatusError",
      human: `Estado de búsqueda inválido: ${status}.`,
      hint: "Usa `found`, `none` o `not_searchable`.",
      exitCode: 2,
    });
  }
  const coverage = requireString(
    params.coverage,
    "coverage",
    '--coverage "folios 1-248 completos"',
  );
  const control = asString(params.control);
  const dryRun = Boolean(args.dryRun);

  if (isNegativeResult(result, status) && !control) {
    throw new AppError("CONTROL_REQUIRED", {
      name: "ControlRequiredError",
      human:
        "Un resultado negativo ('none' / 'sin hallazgos' / '0 resultados') exige `--control` con un nombre conocido hallado en la misma fuente.",
      hint: 'Si el control también falla, registra `--result "not_searchable"` en lugar de declarar ausencia.',
      exitCode: 2,
    });
  }

  const dir = resolveWorkspaceDir(asString(args.dir));
  const entry: SearchLogEntry = {
    at: new Date().toISOString(),
    place: redactPii(place),
    record: redactPii(record),
    years: stripUnsafeControlChars(years),
    read: redactPii(read),
    target: redactPii(target),
    result: redactPii(result),
    control: control ? redactPii(control) : undefined,
    coverage: redactPii(coverage),
    who: process.env.RAICES_AGENT ?? process.env.USER ?? "agent",
  };

  if (!dryRun) {
    withWorkspaceLock(dir, () => appendSearchLog(dir, entry));
  }

  const safeDir = sanitizeNextStepArg(dir);
  emitSuccess(
    { entry, dryRun },
    { dryRun },
    [
      {
        cmd: `raices log seen --dir ${safeDir} --place ${sanitizeNextStepArg(entry.place)}`,
        why: "Verificar el historial actualizado del lugar",
      },
    ],
    outOpts,
    () =>
      dryRun
        ? `${warn("[dry-run]")} Búsqueda válida para registrar (${entry.place} · ${entry.record} ${entry.years}).`
        : `${ok("✓")} Búsqueda registrada: ${bold(entry.place)} · ${entry.record} (${entry.years}) -> ${entry.result}`,
  );
  return 0;
}

function handleRead(args: ParsedArgs, outOpts: OutputOptions): number {
  validateRequestedFields(outOpts.fields, ["entry", "dryRun"]);
  const params = mergeParams<{
    register?: string;
    page?: string;
    text?: string;
    source?: string;
  }>(args, ["register", "page", "text", "source"]);

  const register = requireString(params.register, "register", '--register "DGS-000000001"');
  const page = requireString(params.page, "page", '--page "12"');
  const text = requireString(params.text, "text", '--text "Partida 4: bautismo de..."');
  const sourceId = asString(params.source);
  const dryRun = Boolean(args.dryRun);
  const dir = resolveWorkspaceDir(asString(args.dir));

  const entry: PageReadEntry = {
    at: new Date().toISOString(),
    register: stripUnsafeControlChars(register),
    page: stripUnsafeControlChars(page),
    sourceId,
    content: wrapUntrusted(redactPii(text)),
    who: process.env.RAICES_AGENT ?? process.env.USER ?? "agent",
  };

  if (!dryRun) {
    withWorkspaceLock(dir, () => appendPageLog(dir, entry));
  }

  emitSuccess(
    { entry, dryRun },
    { dryRun },
    [
      {
        cmd: `raices log seen --dir ${sanitizeNextStepArg(dir)} --place ${sanitizeNextStepArg(entry.register)}`,
        why: "Confirmar páginas leídas de este registro",
      },
    ],
    outOpts,
    () =>
      dryRun
        ? `${warn("[dry-run]")} Lectura de folio válida (${entry.register} p.${entry.page}).`
        : `${ok("✓")} Folio registrado: ${bold(entry.register)} p.${entry.page} ${muted("(marcado untrusted, PII redactado)")}`,
  );
  return 0;
}

async function handlePace(args: ParsedArgs, outOpts: OutputOptions): Promise<number> {
  validateRequestedFields(outOpts.fields, [
    "host",
    "scope",
    "allowed",
    "waitMs",
    "state",
    "message",
    "dryRun",
  ]);
  const params = mergeParams<{
    host?: string;
    scope?: string;
    action?: string;
    why?: string;
    gap?: number;
  }>(args, ["host", "scope", "action", "why", "gap"]);

  const host = canonicalizeHost(requireString(params.host, "host", '--host "familysearch.org"'));
  const scope = canonicalizeScope(asString(params.scope));
  const targetLabel = scope ? `${host} [${scope}]` : host;
  const action = requireString(
    params.action,
    "action",
    "--action status|check|refused|clear",
  ).toLowerCase();
  const gapSec = asNumber(params.gap, "gap") ?? 5;
  const dryRun = Boolean(args.dryRun);
  const dir = resolveWorkspaceDir(asString(args.dir));

  if (action === "clear" && !dryRun) {
    const scopeHint = scope ? ` --scope ${scope}` : "";
    const answer = await promptInteractiveConsent(
      `Confirmación humana para reabrir ${targetLabel}. Escribe REABRIR para confirmar: `,
      {
        nonInteractive: Boolean(outOpts.json),
        reason:
          "Reabrir un host bloqueado exige confirmación humana interactiva en una TTY real (sin `--json`).",
        hint: `Ejecuta \`raices log pace --host ${host}${scopeHint} --action clear\` directamente en tu terminal sin \`--json\`.`,
      },
    );
    if (answer !== "REABRIR") {
      throw new AppError("CONSENT_DECLINED", {
        name: "ConsentDeclinedError",
        human: `Reapertura de ${targetLabel} cancelada.`,
        hint: "Revisa manualmente el estado del portal antes de reabrirlo.",
        exitCode: 2,
      });
    }
  }

  const outcome = withWorkspaceLock(dir, () => {
    const state = loadPaceState(dir, host, scope);
    const now = Date.now();

    if (action === "clear") {
      const next = scope
        ? { host, scope, lastAt: state.lastAt, closedUntil: 0, refusals: 0, why: "" }
        : { host, lastAt: state.lastAt, closedUntil: 0, refusals: 0, why: "" };
      if (!dryRun) savePaceState(dir, next);
      return {
        allowed: true,
        waitMs: 0,
        state: next,
        message: `${targetLabel} reabierto manualmente.`,
      };
    }

    if (action === "refused") {
      const why = stripUnsafeControlChars(requireString(params.why, "why", '--why "429"'));
      const nextRefusals = state.refusals + 1;
      const closedUntil = nextRefusals >= 2 ? Number.MAX_SAFE_INTEGER : now + 20 * 60 * 1000;
      const next = scope
        ? { host, scope, lastAt: now, closedUntil, refusals: nextRefusals, why }
        : { host, lastAt: now, closedUntil, refusals: nextRefusals, why };
      if (!dryRun) savePaceState(dir, next);
      return {
        allowed: false,
        waitMs: 0,
        state: next,
        message:
          nextRefusals >= 2
            ? `${targetLabel} cerrado indefinidamente tras 2 rechazos (${why}). Requiere revisión humana en terminal.`
            : `${targetLabel} cerrado 20 minutos para todos los agentes (${why}).`,
      };
    }

    if (action === "status" || action === "check") {
      if (state.refusals >= 2) {
        return {
          allowed: false,
          waitMs: 0,
          state,
          message: `${targetLabel} bloqueado tras ${state.refusals} rechazos (${state.why}). Detén consultas y pide intervención humana.`,
        };
      }
      if (state.closedUntil > now) {
        const remMin = Math.ceil((state.closedUntil - now) / 60000);
        return {
          allowed: false,
          waitMs: state.closedUntil - now,
          state,
          message: `${targetLabel} en enfriamiento por ~${remMin} min (${state.why}). Trabaja en fuentes locales u otro portal.`,
        };
      }
      const waitMs = Math.max(0, state.lastAt + gapSec * 1000 - now);
      if (action === "check") {
        const next = scope
          ? { ...state, scope, lastAt: now + waitMs }
          : { ...state, lastAt: now + waitMs };
        if (!dryRun) savePaceState(dir, next);
        return {
          allowed: true,
          waitMs,
          state: next,
          message:
            waitMs > 0
              ? `Turno concedido tras ${Math.ceil(waitMs / 1000)}s.`
              : `Turno concedido para ${targetLabel}.`,
        };
      }
      return { allowed: true, waitMs, state, message: `${targetLabel} abierto.` };
    }

    throw new AppError("INVALID_PACE_ACTION", {
      name: "InvalidPaceActionError",
      human: `Acción de pace inválida: ${action}.`,
      hint: "Usa `status`, `check`, `refused` o `clear`.",
      exitCode: 2,
    });
  });

  emitSuccess(
    {
      host,
      scope: scope ?? "default",
      allowed: outcome.allowed,
      waitMs: outcome.waitMs,
      state: outcome.state,
      message: outcome.message,
      dryRun,
    },
    { dryRun },
    [],
    outOpts,
    () =>
      dryRun
        ? `${warn("[dry-run]")} ${outcome.message}`
        : outcome.allowed
          ? `${ok("✓")} ${outcome.message}`
          : action === "refused"
            ? `${warn("!")} ${outcome.message}`
            : `${danger("✕")} ${outcome.message}`,
  );
  if (action === "refused") return 0;
  return outcome.allowed ? 0 : 2;
}
