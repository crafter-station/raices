#!/usr/bin/env node
import { parseArgv } from "./cli/foundation/argv.js";
import { printBanner } from "./cli/foundation/banner.js";
import { AppError } from "./cli/foundation/error-map.js";
import { detectMode } from "./cli/platform/detect.js";
import { bold, muted } from "./cli/platform/style.js";
import { runCatalog } from "./commands/catalog.js";
import { runEdge } from "./commands/edge.js";
import { runFeedback } from "./commands/feedback.js";
import { asString, camelToKebab, normalizeGlobalParams } from "./commands/helpers.js";
import { runLog } from "./commands/log.js";
import { runPerson } from "./commands/person.js";
import { COMMAND_SCHEMAS, getCommandSchema } from "./commands/registry.js";
import { runSchema } from "./commands/schema.js";
import { runSkills } from "./commands/skills.js";
import { runSource } from "./commands/source.js";
import { runTree } from "./commands/tree.js";
import { runVerify } from "./commands/verify.js";
import { emitError, emitSuccess, type OutputOptions } from "./core/envelope.js";
import { reportCliCrash } from "./core/rsi-telemetry.js";
import { CLI_VERSION } from "./core/version.js";

const VERSION = CLI_VERSION;
const TAGLINE = "Tu árbol genealógico con tu agente de IA · Cada dato con su partida";

const NAMESPACE_DESCRIPTIONS: Record<string, string> = {
  schema: "Contrato JSON versionado de todos los comandos",
  tree: "Ciclo del archivo, auditoria y exportacion (Found/GEDCOM 7/HTML)",
  person: "Personas con doble apellido, variantes y dossier compacto",
  source: "Fuentes con grupo de independencia y hash SHA-256",
  edge: "Aristas hijo -> padre con grado calculado G0..G4",
  catalog: "Catalogo offline LATAM (PE probado; AR/MX/CO/CL experimental)",
  log: "Log compartido con --control obligatorio y circuit-breaker",
  verify: "Lectura ciega sin EXIF con modelo de otra familia",
  skills: "Skills embebidas sincronizadas con la version instalada (list/get/path)",
  feedback: "Registro local JSONL de friccion para RSI (crafter.feedback/v1)",
};

function formatGlobalHelp(): string {
  const commandLines = Object.entries(NAMESPACE_DESCRIPTIONS).map(
    ([ns, desc]) => `  ${ns.padEnd(12)} ${desc}`,
  );
  return [
    `${bold("Usage:")} raices <recurso> <accion> [flags]`,
    `${bold("Atajo:")} raices init [--dir ./arbol] [--title "..."] [--private-living]`,
    "",
    "Commands:",
    ...commandLines,
    "",
    "Global Flags:",
    "  --dir <ruta>      Directorio del archivo (default: ./arbol, $RAICES_DIR o $RAICES_HOME)",
    "  --json            Fuerza salida JSON (automatico cuando stdout no es TTY)",
    "  --fields <csv>    Filtra campos de salida para ahorrar contexto",
    "  --params <json>   Objeto JSON canonico de entrada (prevalece sobre flags)",
    "  --dry-run         Previsualiza mutaciones sin escribir en disco",
    "  --help, -h        Muestra esta ayuda",
    "  --version, -v     Muestra la version",
    "",
    muted("Instala la skill companera: npx skills add crafter-station/raices"),
  ].join("\n");
}

function formatNamespaceHelp(noun: string): string | null {
  if (noun === "schema") {
    const entry = getCommandSchema("schema");
    return entry ? formatCommandHelp(entry.id) : null;
  }
  const entries = COMMAND_SCHEMAS.filter((c) => c.noun === noun);
  if (entries.length === 0) return null;
  const subLines = entries.map((e) => `  ${e.verb.padEnd(12)} ${e.summary}`);
  return [
    `${bold("Usage:")} raices ${noun} <accion> [flags]`,
    "",
    NAMESPACE_DESCRIPTIONS[noun] ?? "",
    "",
    "Commands:",
    ...subLines,
    "",
    `Ejecuta \`raices ${noun} <accion> --help\` para ver todos los flags.`,
  ].join("\n");
}

const GLOBAL_HELP_FLAGS = new Set(["dir", "json", "fields", "params"]);

function formatCommandHelp(opId: string): string | null {
  const entry = getCommandSchema(opId);
  if (!entry) return null;
  const flagEntries = Object.entries(entry.input).filter(([k]) => !GLOBAL_HELP_FLAGS.has(k));
  const flagWidth = Math.max(20, ...flagEntries.map(([k]) => camelToKebab(k).length + 2));
  const flagLines = flagEntries.map(([k, v]) => {
    const req = v.required ? " (obligatorio)" : "";
    const en = v.enum ? ` [${v.enum.join("|")}]` : "";
    return `  --${camelToKebab(k).padEnd(flagWidth)} ${v.description}${en}${req}`;
  });
  return [
    `${bold("Usage:")} raices ${entry.noun} ${entry.verb} [flags]`,
    "",
    entry.summary,
    "",
    "Options:",
    ...flagLines,
    `  --${"dir".padEnd(flagWidth)} Directorio del archivo ($RAICES_DIR / $RAICES_HOME)`,
    `  --${"json".padEnd(flagWidth)} Emitir JSON estructurado`,
    `  --${"fields".padEnd(flagWidth)} Filtrar campos por coma`,
    `  --${"params".padEnd(flagWidth)} Objeto JSON canonico de entrada`,
  ].join("\n");
}

function showBanner(): void {
  printBanner({
    name: "raices",
    tagline: TAGLINE,
    version: VERSION,
    gradient: ["#F59E0B", "#10B981"],
  });
}

export async function runCli(argv: string[] = process.argv.slice(2)): Promise<number> {
  const startedAt = Date.now();
  const rawArgs = parseArgv(argv);
  const initialOutOpts: OutputOptions = {
    json: Boolean(rawArgs.json),
    fields: asString(rawArgs.fields),
  };
  let commandLabel = "cli";

  try {
    const args = normalizeGlobalParams(rawArgs);
    const outOpts: OutputOptions = {
      json: Boolean(args.json),
      fields: asString(args.fields),
    };
    if (args.version === true || args.v === true) {
      const mode = detectMode({ json: outOpts.json });
      if (mode === "json") {
        emitSuccess({ name: "raices", version: VERSION }, {}, [], outOpts, () => "");
      } else {
        process.stdout.write(`raices ${VERSION}\n`);
      }
      return 0;
    }

    const pos = args._;
    const noun = pos[0]?.toLowerCase();
    const verb = pos[1]?.toLowerCase() ?? "";
    if (noun) commandLabel = verb ? `${noun} ${verb}` : noun;

    if (args.help === true || args.h === true || noun === "help") {
      if (args.json === true) {
        const candidate = noun && noun !== "help" ? `${noun}${verb ? `-${verb}` : ""}` : "";
        const opArg = candidate && getCommandSchema(candidate) ? [candidate] : [];
        return runSchema({ _: ["schema", ...opArg] }, outOpts);
      }

      if (process.stderr.isTTY) showBanner();
      const targetNoun = noun === "help" ? verb : noun;
      const targetVerb = noun === "help" ? (pos[2]?.toLowerCase() ?? "") : verb;

      if (targetNoun && targetVerb) {
        const cmdHelp = formatCommandHelp(`${targetNoun}-${targetVerb}`);
        if (cmdHelp) {
          process.stdout.write(`${cmdHelp}\n`);
          return 0;
        }
      }
      if (targetNoun) {
        const nsHelp = formatNamespaceHelp(targetNoun);
        if (nsHelp) {
          process.stdout.write(`${nsHelp}\n`);
          return 0;
        }
      }
      process.stdout.write(`${formatGlobalHelp()}\n`);
      return 0;
    }

    if (!noun) {
      const mode = detectMode({ json: outOpts.json });
      if (mode === "json") {
        emitSuccess(
          {
            name: "raices",
            version: VERSION,
            operationsCount: COMMAND_SCHEMAS.length,
          },
          {},
          [
            { cmd: "raices schema", why: "Inspeccionar el contrato completo de operaciones" },
            { cmd: "raices tree init --dir ./arbol", why: "Crear un archivo genealógico local" },
          ],
          outOpts,
          () => "",
        );
      } else {
        showBanner();
        process.stderr.write(`${formatGlobalHelp()}\n`);
      }
      return 0;
    }

    if (noun === "init") {
      return await runTree("init", args, outOpts);
    }
    if (noun === "schema") {
      return runSchema(args, outOpts);
    }
    if (noun === "tree") {
      return await runTree(verb, args, outOpts);
    }
    if (noun === "person") {
      return runPerson(verb, args, outOpts);
    }
    if (noun === "source") {
      return runSource(verb, args, outOpts);
    }
    if (noun === "edge") {
      return runEdge(verb, args, outOpts);
    }
    if (noun === "catalog") {
      return runCatalog(verb, args, outOpts);
    }
    if (noun === "log") {
      return await runLog(verb, args, outOpts);
    }
    if (noun === "verify") {
      return runVerify(verb, args, outOpts);
    }
    if (noun === "skills") {
      return runSkills(verb, args, outOpts);
    }
    if (noun === "feedback") {
      return await runFeedback(verb, args, outOpts);
    }

    throw new AppError("UNKNOWN_COMMAND", {
      name: "UnknownCommandError",
      human: `Comando desconocido: \`${noun}\`.`,
      hint: "Ejecuta `raices --help` o `raices schema` para ver los comandos disponibles.",
      exitCode: 2,
    });
  } catch (err) {
    const code = emitError(err, initialOutOpts);
    if (code === 1) {
      const errorCode = err instanceof AppError ? err.code : "INTERNAL_ERROR";
      const errorName = err instanceof Error ? err.name : "InternalError";
      await reportCliCrash({
        command: commandLabel,
        errorCode,
        errorName,
        cliVersion: VERSION,
        exitCode: 1,
        durationMs: Date.now() - startedAt,
      });
    }
    return code;
  }
}

const isDirectRun =
  process.argv[1] &&
  (process.argv[1].endsWith("cli.ts") ||
    process.argv[1].endsWith("cli.js") ||
    process.argv[1].endsWith("raices"));

if (isDirectRun) {
  const handleBrokenPipe = (err: NodeJS.ErrnoException): void => {
    if (err.code === "EPIPE") {
      process.exit(0);
    }
    throw err;
  };
  process.stdout.on("error", handleBrokenPipe);
  process.stderr.on("error", handleBrokenPipe);

  runCli().then((code) => {
    if (code !== 0) process.exitCode = code;
  });
}
