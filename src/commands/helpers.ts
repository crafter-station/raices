import { createInterface } from "node:readline";
import type { ParsedArgs } from "../cli/foundation/argv.js";
import { AppError } from "../cli/foundation/error-map.js";
import {
  bold,
  dim,
  info,
  muted,
  ok,
  padStartVisible,
  padVisible,
  truncateVisible,
  visibleWidth,
  warn,
} from "../cli/platform/style.js";
import { type ArchiveStats, formatPersonName } from "../core/store.js";
import type { Archive, Grade, LivingVault } from "../core/types.js";

const GLOBAL_FLAG_KEYS = new Set([
  "_",
  "json",
  "fields",
  "dir",
  "dryRun",
  "help",
  "h",
  "version",
  "v",
  "params",
]);

export function validateRequestedFields(
  fieldsRaw: string | undefined,
  validKeys: readonly string[],
): void {
  if (!fieldsRaw) return;
  const fields = fieldsRaw
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  if (fields.length === 0) return;
  const valid = new Set(validKeys);
  const matched = fields.filter((f) => valid.has(f));
  if (matched.length === 0) {
    throw new AppError("UNKNOWN_FIELD", {
      name: "UnknownFieldError",
      human: `Ninguno de los campos solicitados existe: ${fields.join(", ")}.`,
      hint: `Campos disponibles: ${validKeys.join(", ")}.`,
      exitCode: 2,
    });
  }
}

export function normalizeGlobalParams(args: ParsedArgs): ParsedArgs {
  if (args.params === undefined) return args;
  if (typeof args.params !== "string") {
    throw new AppError("INVALID_PARAMS", {
      name: "InvalidParamsError",
      human: "`--params` debe ser un string JSON válido.",
      hint: 'Ejemplo: --params \'{"given":"Maria","paterno":"Mendoza"}\'',
      exitCode: 2,
    });
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(args.params);
  } catch (err) {
    throw new AppError(
      "INVALID_PARAMS_JSON",
      {
        name: "InvalidParamsJsonError",
        human: "No se pudo parsear `--params` como JSON.",
        hint: "Verifica comillas y llaves en el objeto JSON pasado a `--params`.",
        exitCode: 2,
      },
      err,
    );
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new AppError("INVALID_PARAMS_SHAPE", {
      name: "InvalidParamsShapeError",
      human: "`--params` debe ser un objeto JSON.",
      hint: "Pasa un objeto plano con las propiedades del comando.",
      exitCode: 2,
    });
  }
  const obj = parsed as Record<string, unknown>;
  const next: ParsedArgs = { ...args };
  for (const globalKey of ["dir", "dryRun", "json", "fields"]) {
    if (obj[globalKey] !== undefined) {
      next[globalKey] = obj[globalKey];
    }
  }
  return next;
}

export function mergeParams<T extends Record<string, unknown>>(
  args: ParsedArgs,
  allowedKeys: readonly string[],
): T {
  const allowed = new Set([...GLOBAL_FLAG_KEYS, ...allowedKeys]);
  for (const key of Object.keys(args)) {
    if (!allowed.has(key)) {
      throw new AppError("UNKNOWN_FLAG", {
        name: "UnknownFlagError",
        human: `Flag no reconocido: --${camelToKebab(key)}.`,
        hint: `Usa \`raices schema\` o \`--help\` para ver los flags válidos.`,
        exitCode: 2,
      });
    }
  }

  const merged: Record<string, unknown> = {};
  for (const key of allowedKeys) {
    if (args[key] !== undefined) merged[key] = args[key];
  }

  if (args.params !== undefined) {
    if (typeof args.params !== "string") {
      throw new AppError("INVALID_PARAMS", {
        name: "InvalidParamsError",
        human: "`--params` debe ser un string JSON válido.",
        hint: 'Ejemplo: --params \'{"given":"Maria","paterno":"Mendoza"}\'',
        exitCode: 2,
      });
    }
    let parsed: unknown;
    try {
      parsed = JSON.parse(args.params);
    } catch (err) {
      throw new AppError(
        "INVALID_PARAMS_JSON",
        {
          name: "InvalidParamsJsonError",
          human: "No se pudo parsear `--params` como JSON.",
          hint: "Verifica comillas y llaves en el objeto JSON pasado a `--params`.",
          exitCode: 2,
        },
        err,
      );
    }
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      throw new AppError("INVALID_PARAMS_SHAPE", {
        name: "InvalidParamsShapeError",
        human: "`--params` debe ser un objeto JSON.",
        hint: "Pasa un objeto plano con las propiedades del comando.",
        exitCode: 2,
      });
    }
    const obj = parsed as Record<string, unknown>;
    for (const [k, v] of Object.entries(obj)) {
      if (k === "grade" || k === "verified") {
        throw new AppError("GRADE_IS_COMPUTED", {
          name: "GradeIsComputedError",
          human:
            "El campo `grade`/`verified` es calculado por el CLI y no puede escribirse manualmente.",
          hint: "Registra fuentes y evidencia reales; el CLI calcula G0..G4 automáticamente.",
          exitCode: 2,
        });
      }
      if (!allowed.has(k)) {
        throw new AppError("UNKNOWN_PARAM", {
          name: "UnknownParamError",
          human: `Propiedad no reconocida en --params: ${k}.`,
          hint: "Consulta `raices schema` para ver el contrato exacto.",
          exitCode: 2,
        });
      }
      merged[k] = v;
    }
  }

  return merged as T;
}

export function camelToKebab(s: string): string {
  return s.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`);
}

export function asString(val: unknown): string | undefined {
  if (typeof val === "string") return val.trim();
  if (Array.isArray(val) && typeof val[0] === "string") return val[0].trim();
  return undefined;
}

export function asStringArray(val: unknown): string[] {
  if (val === undefined || val === null) return [];
  if (Array.isArray(val)) return val.map((x) => String(x).trim()).filter(Boolean);
  if (typeof val === "string") {
    return val
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
  }
  return [];
}

export function asRepeatedStringArray(val: unknown): string[] {
  if (val === undefined || val === null) return [];
  if (Array.isArray(val)) return val.map((x) => String(x).trim()).filter(Boolean);
  if (typeof val === "string") {
    const trimmed = val.trim();
    return trimmed ? [trimmed] : [];
  }
  return [];
}

export function asNumber(val: unknown, fieldName: string): number | undefined {
  if (val === undefined || val === null || val === "") return undefined;
  const n = typeof val === "number" ? val : Number(String(val));
  if (!Number.isFinite(n)) {
    throw new AppError("INVALID_NUMBER", {
      name: "InvalidNumberError",
      human: `El campo \`${fieldName}\` debe ser un número válido.`,
      hint: `Recibido: ${String(val)}`,
      exitCode: 2,
    });
  }
  return n;
}

export function asBoolean(val: unknown): boolean | undefined {
  if (val === undefined || val === null) return undefined;
  if (typeof val === "boolean") return val;
  if (typeof val === "string") {
    const low = val.toLowerCase().trim();
    if (low === "true" || low === "1" || low === "si" || low === "yes") return true;
    if (low === "false" || low === "0" || low === "no") return false;
  }
  return undefined;
}

export function requireString(val: unknown, flagName: string, example?: string): string {
  const s = asString(val);
  if (!s) {
    throw new AppError("MISSING_REQUIRED", {
      name: "MissingRequiredError",
      human: `Falta el parámetro obligatorio \`--${flagName}\`.`,
      hint: example
        ? `Ejemplo: ${example}`
        : "Ejecuta `raices schema` para ver los campos requeridos.",
      exitCode: 2,
    });
  }
  return s;
}

export function styleGrade(grade: Grade): string {
  switch (grade) {
    case "G4":
      return ok("G4");
    case "G3":
      return ok("G3");
    case "G2":
      return info("G2");
    case "G1":
      return warn("G1");
    case "G0":
      return muted("G0");
  }
}

export function formatDeltaLine(change: string, before: ArchiveStats, after: ArchiveStats): string {
  return `${ok("✓")} ${bold(change)} ${dim("·")} ${muted(`evidencia >=G2: ${before.documentedPct}% -> ${after.documentedPct}% | gen: ${after.maxGeneration}`)}`;
}

export function renderAsciiTree(archive: Archive, rootId?: string, vault?: LivingVault): string {
  const root = rootId ?? archive.config.rootPersonId ?? Object.keys(archive.persons).sort()[0];
  if (!root || !archive.persons[root]) return muted("(árbol vacío)");

  const up = new Map<string, { parentId: string; role: string; grade: Grade }[]>();
  for (const e of Object.values(archive.edges)) {
    const list = up.get(e.childId) ?? [];
    list.push({ parentId: e.parentId, role: e.role === "father" ? "P" : "M", grade: e.grade });
    up.set(e.childId, list);
  }

  const lines: string[] = [];
  const visited = new Set<string>();

  const walk = (id: string, prefix: string, isLast: boolean, edgeLabel?: string): void => {
    const p = archive.persons[id];
    if (!p) return;
    const conn = edgeLabel ? (isLast ? "└── " : "├── ") : "";
    const livingTag = p.living ? muted(" [vivo]") : "";
    const years =
      !p.living && (p.birth?.year || p.death?.year)
        ? muted(` (${p.birth?.year ?? "?"}-${p.death?.year ?? "?"})`)
        : "";
    const tag = edgeLabel ? `${edgeLabel} ` : "";
    lines.push(
      `${prefix}${conn}${tag}${bold(p.id)} ${formatPersonName(p, vault)}${years}${livingTag}`,
    );

    if (visited.has(id)) return;
    visited.add(id);

    const parents = (up.get(id) ?? []).sort((a, b) => a.role.localeCompare(b.role));
    const nextPrefix = edgeLabel ? prefix + (isLast ? "    " : "│   ") : "";
    parents.forEach((par, idx) => {
      walk(
        par.parentId,
        nextPrefix,
        idx === parents.length - 1,
        `[${par.role} ${styleGrade(par.grade)}]`,
      );
    });
  };

  walk(root, "", true);
  return lines.join("\n");
}

export type TableOptions = {
  rightAlign?: number[];
  maxColWidth?: number;
};

export function renderAlignedTable(
  headers: string[],
  rows: string[][],
  opts: TableOptions = {},
): string {
  const rightSet = new Set(opts.rightAlign ?? []);
  const maxCol = opts.maxColWidth ?? 56;
  const trimmedRows = rows.map((row) =>
    row.map((cell) => (visibleWidth(cell) > maxCol ? truncateVisible(cell, maxCol) : cell)),
  );
  const widths = headers.map((h, i) =>
    Math.max(visibleWidth(h), ...trimmedRows.map((r) => visibleWidth(r[i] ?? ""))),
  );
  const padCell = (text: string, idx: number, width: number): string =>
    rightSet.has(idx) ? `${padStartVisible(text, width)}  ` : padVisible(text, width + 2);

  const headerLine = headers.map((h, i) => padCell(bold(h), i, widths[i] ?? 0)).join("");
  const sepLine = muted(widths.map((w) => "-".repeat(w)).join("  "));
  const bodyLines = trimmedRows.map((row) =>
    row
      .map((cell, i) => padCell(cell, i, widths[i] ?? 0))
      .join("")
      .trimEnd(),
  );
  return [headerLine.trimEnd(), sepLine, ...bodyLines].join("\n");
}

export async function promptInteractiveConsent(
  question: string,
  opts: { nonInteractive?: boolean; reason?: string; hint?: string } = {},
): Promise<string> {
  if (opts.nonInteractive || !process.stdin.isTTY || !process.stderr.isTTY) {
    throw new AppError("TTY_CONSENT_REQUIRED", {
      name: "TtyConsentRequiredError",
      human:
        opts.reason ??
        "Esta acción exige confirmación humana interactiva en una TTY real (sin `--json`).",
      hint: opts.hint ?? "Ejecuta el comando directamente en tu terminal sin `--json`.",
      exitCode: 2,
    });
  }
  const rl = createInterface({ input: process.stdin, output: process.stderr });
  return new Promise((resolveAnswer) => {
    rl.question(question, (answer) => {
      rl.close();
      resolveAnswer(answer.trim());
    });
  });
}
