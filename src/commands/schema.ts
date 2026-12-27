import type { ParsedArgs } from "../cli/foundation/argv.js";
import { AppError } from "../cli/foundation/error-map.js";
import { bold, muted } from "../cli/platform/style.js";
import { emitSuccess, type OutputOptions } from "../core/envelope.js";
import { isRsiTelemetryEnabled, resolveRsiEndpoint } from "../core/rsi-telemetry.js";
import { renderAlignedTable } from "./helpers.js";
import { COMMAND_SCHEMAS, getCommandSchema } from "./registry.js";

export function runSchema(args: ParsedArgs, outOpts: OutputOptions): number {
  const pos1 = args._[1];
  const pos2 = args._[2];
  const fromFlag = typeof args.operation === "string" ? args.operation : undefined;
  const op = fromFlag ?? (pos1 === "get" ? pos2 : pos1);
  if (op) {
    const found = getCommandSchema(op);
    if (!found) {
      throw new AppError("UNKNOWN_OPERATION", {
        name: "UnknownOperationError",
        human: `Operación desconocida: ${op}.`,
        hint: "Ejecuta `raices schema` sin argumentos para listar todas las operaciones.",
        exitCode: 2,
      });
    }
    emitSuccess(
      { schemaVersion: 1, command: found },
      { operation: found.id },
      [{ cmd: `raices ${found.noun} ${found.verb} --help`, why: "Ver ayuda rápida del comando" }],
      outOpts,
      () => {
        const rows = Object.entries(found.input).map(([k, v]) => [
          `--${k}`,
          v.type,
          v.required ? "si" : "no",
          v.description,
        ]);
        return [
          `${bold(`raices ${found.noun} ${found.verb}`)} ${muted(`(${found.id})`)}`,
          found.summary,
          "",
          renderAlignedTable(["Campo", "Tipo", "Req", "Descripcion"], rows),
        ].join("\n");
      },
    );
    return 0;
  }

  emitSuccess(
    {
      schemaVersion: 1,
      total: COMMAND_SCHEMAS.length,
      rsiEndpoint: resolveRsiEndpoint(),
      rsiEnabled: isRsiTelemetryEnabled(),
      commands: COMMAND_SCHEMAS,
    },
    { schemaVersion: 1 },
    [{ cmd: "raices tree init --dir ./arbol", why: "Crear tu primer archivo familiar local" }],
    outOpts,
    () => {
      const rows = COMMAND_SCHEMAS.map((c) => [
        c.id,
        `raices ${c.noun} ${c.verb}`,
        c.mutates ? "escritura" : "lectura",
        c.summary,
      ]);
      return [
        `${bold("raices schema")} ${muted("v1")} (${COMMAND_SCHEMAS.length} operaciones)`,
        "",
        renderAlignedTable(["ID", "Comando", "Modo", "Resumen"], rows),
      ].join("\n");
    },
  );
  return 0;
}
