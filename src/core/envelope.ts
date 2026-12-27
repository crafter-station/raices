import { AppError } from "../cli/foundation/error-map.js";
import { detectMode, type OutputMode } from "../cli/platform/detect.js";
import { bold, danger, dim, muted } from "../cli/platform/style.js";
import type { NextStep, SuccessEnvelope } from "./types.js";

export type OutputOptions = {
  json?: boolean;
  fields?: string;
};

export function resolveMode(opts: OutputOptions): OutputMode {
  return detectMode({ json: opts.json });
}

export function parseFields(raw?: string): string[] | undefined {
  if (!raw) return undefined;
  const fields = raw
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  return fields.length > 0 ? fields : undefined;
}

function pickFromRecord(obj: Record<string, unknown>, fields: string[]): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const field of fields) {
    if (field in obj) {
      out[field] = obj[field];
    }
  }
  return out;
}

export function applyFieldsFilter<T>(data: T, fields?: string[]): unknown {
  if (!fields || fields.length === 0) return data;
  if (Array.isArray(data)) {
    return data.map((item) =>
      item && typeof item === "object"
        ? pickFromRecord(item as Record<string, unknown>, fields)
        : item,
    );
  }
  if (data && typeof data === "object") {
    const rec = data as Record<string, unknown>;
    if ("items" in rec && Array.isArray(rec.items)) {
      const first = rec.items[0];
      if (first && typeof first === "object") {
        const sample = first as Record<string, unknown>;
        const matched = fields.filter((f) => f in sample);
        if (matched.length === 0) {
          throw new AppError("UNKNOWN_FIELD", {
            name: "UnknownFieldError",
            human: `Ninguno de los campos solicitados existe en items: ${fields.join(", ")}.`,
            hint: `Campos disponibles: ${Object.keys(sample).join(", ")}.`,
            exitCode: 2,
          });
        }
      }
      return {
        ...rec,
        items: rec.items.map((item) =>
          item && typeof item === "object"
            ? pickFromRecord(item as Record<string, unknown>, fields)
            : item,
        ),
      };
    }
    const filtered = pickFromRecord(rec, fields);
    if (Object.keys(filtered).length === 0) {
      throw new AppError("UNKNOWN_FIELD", {
        name: "UnknownFieldError",
        human: `Ninguno de los campos solicitados existe: ${fields.join(", ")}.`,
        hint: `Campos disponibles: ${Object.keys(rec).join(", ")}.`,
        exitCode: 2,
      });
    }
    return filtered;
  }
  return data;
}

export function emitSuccess<T>(
  data: T,
  meta: Record<string, unknown>,
  nextSteps: NextStep[],
  opts: OutputOptions,
  humanRenderer: (data: T, meta: Record<string, unknown>, nextSteps: NextStep[]) => string,
): void {
  const fields = parseFields(opts.fields);
  const filtered = applyFieldsFilter(data, fields);
  const mode = resolveMode(opts);

  if (mode === "json") {
    const envelope: SuccessEnvelope<unknown> = {
      version: 1,
      ok: true,
      data: filtered,
      meta,
      nextSteps,
    };
    process.stdout.write(`${JSON.stringify(envelope, null, 2)}\n`);
    return;
  }

  const body = humanRenderer(filtered as T, meta, nextSteps);
  process.stdout.write(body.endsWith("\n") ? body : `${body}\n`);
  if (nextSteps.length > 0) {
    process.stdout.write(`\n${bold("Siguientes pasos:")}\n`);
    const limit = Math.min(nextSteps.length, 3);
    for (let i = 0; i < limit; i++) {
      const step = nextSteps[i];
      if (!step) continue;
      process.stdout.write(`  ${dim("->")} ${step.cmd}\n     ${muted(step.why)}\n`);
    }
  }
}

export function emitError(err: unknown, opts: OutputOptions): number {
  const appErr =
    err instanceof AppError
      ? err
      : new AppError(
          "INTERNAL_ERROR",
          {
            name: "InternalError",
            human: err instanceof Error ? err.message : String(err),
            exitCode: 1,
          },
          err,
        );

  const mode = resolveMode(opts);
  if (mode === "json") {
    process.stdout.write(`${JSON.stringify(appErr.toJSON(), null, 2)}\n`);
  } else {
    process.stderr.write(
      `${danger("Error", "stderr")} ${muted(`[${appErr.code}]`, "stderr")} ${appErr.human}\n`,
    );
    if (appErr.hint) {
      process.stderr.write(`${muted(`Sugerencia: ${appErr.hint}`, "stderr")}\n`);
    }
  }
  return appErr.exitCode;
}
