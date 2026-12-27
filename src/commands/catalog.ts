import type { ParsedArgs } from "../cli/foundation/argv.js";
import { AppError } from "../cli/foundation/error-map.js";
import { bold, danger, info, muted, ok, warn } from "../cli/platform/style.js";
import { emitSuccess, type OutputOptions } from "../core/envelope.js";
import { sanitizeNextStepArg } from "../core/sanitize.js";
import type { CountryCode, CoverageStatus, NextStep } from "../core/types.js";
import { LATAM_CATALOG, queryCatalog } from "../data/catalog-latam.js";
import { asString, mergeParams, renderAlignedTable, requireString } from "./helpers.js";

const VALID_COUNTRIES = new Set<CountryCode>(["PE", "AR", "MX", "CO", "CL"]);

function styleStatus(status: CoverageStatus): string {
  switch (status) {
    case "available":
      return ok("disponible");
    case "partial":
      return warn("parcial");
    case "restricted":
      return warn("restringido");
    case "not_digitized":
      return danger("no_digitalizado");
    case "destroyed":
      return danger("destruido");
    case "unknown":
      return muted("desconocido");
  }
}

function parseYearsRange(raw?: string): { yearsFrom?: number; yearsTo?: number } {
  if (!raw) return {};
  const parts = raw
    .split(/[:-]/)
    .map((s) => s.trim())
    .filter(Boolean);
  if (parts.length === 1 && parts[0]) {
    const y = Number.parseInt(parts[0], 10);
    if (!Number.isFinite(y)) {
      throw new AppError("INVALID_YEARS", {
        name: "InvalidYearsError",
        human: `Rango de años inválido: ${raw}.`,
        hint: "Usa `1880:1930` o un año único como `1905`.",
        exitCode: 2,
      });
    }
    return { yearsFrom: y, yearsTo: y };
  }
  if (parts.length >= 2 && parts[0] && parts[1]) {
    const y1 = Number.parseInt(parts[0], 10);
    const y2 = Number.parseInt(parts[1], 10);
    if (!Number.isFinite(y1) || !Number.isFinite(y2) || y1 > y2) {
      throw new AppError("INVALID_YEARS", {
        name: "InvalidYearsError",
        human: `Rango de años inválido: ${raw}.`,
        hint: "Usa `desde:hasta` con desde <= hasta (ej. 1880:1930).",
        exitCode: 2,
      });
    }
    return { yearsFrom: y1, yearsTo: y2 };
  }
  return {};
}

export function runCatalog(verb: string, args: ParsedArgs, outOpts: OutputOptions): number {
  switch (verb) {
    case "check":
      return handleCheck(args, outOpts);
    case "list":
      return handleList(args, outOpts);
    default:
      throw new AppError("UNKNOWN_VERB", {
        name: "UnknownVerbError",
        human: `Subcomando desconocido para \`catalog\`: ${verb || "(vacío)"}.`,
        hint: "Usa `raices catalog check|list`.",
        exitCode: 2,
      });
  }
}

function handleCheck(args: ParsedArgs, outOpts: OutputOptions): number {
  const params = mergeParams<{
    country?: string;
    place?: string;
    years?: string;
    event?: string;
  }>(args, ["country", "place", "years", "event"]);

  const countryRaw = requireString(
    params.country,
    "country",
    "--country PE|AR|MX|CO|CL",
  ).toUpperCase() as CountryCode;
  if (!VALID_COUNTRIES.has(countryRaw)) {
    throw new AppError("INVALID_COUNTRY", {
      name: "InvalidCountryError",
      human: `País no incluido en v0.1: ${countryRaw}.`,
      hint: "Países soportados hoy: PE (probado), AR, MX, CO, CL (experimentales).",
      exitCode: 2,
    });
  }

  const place = asString(params.place);
  const event = asString(params.event);
  const { yearsFrom, yearsTo } = parseYearsRange(asString(params.years));

  const { items, suggestions } = queryCatalog({
    country: countryRaw,
    place,
    yearsFrom,
    yearsTo,
    event,
  });
  const hasStopSignal =
    items.length > 0 &&
    items.every((i) => i.status === "not_digitized" || i.status === "destroyed");

  const safePlace = sanitizeNextStepArg(place ?? countryRaw);
  const nextSteps: NextStep[] = [
    {
      cmd: `raices log seen --place ${safePlace}`,
      why: "Revisar si ya se buscó este lugar antes de abrir portales",
    },
  ];
  if (hasStopSignal) {
    nextSteps.push({
      cmd: `raices log search --place ${safePlace} --record catalogo --years ${sanitizeNextStepArg(asString(params.years) ?? "1800-1920")} --read "preflight catalogo offline" --for cobertura --result not_searchable --coverage "catalogo curado"`,
      why: "Registrar límite digital para evitar que otros agentes quemen tokens",
    });
  }

  emitSuccess(
    {
      country: countryRaw,
      place,
      years: asString(params.years),
      matchesCount: items.length,
      hasStopSignal,
      items,
      suggestions,
    },
    { offlineCatalog: true },
    nextSteps,
    outOpts,
    () => {
      if (items.length === 0) {
        const lines = [
          `${warn("!")} 0 coincidencias exactas para ${countryRaw} ${place ?? ""} (${asString(params.years) ?? "todos los años"}).`,
        ];
        if (suggestions.length > 0) {
          lines.push("", bold("Sugerencias amplias del mismo país/periodo:"));
          for (const s of suggestions.slice(0, 3)) {
            lines.push(
              `  - ${bold(s.region)} [${s.status}] (${s.yearsFrom}-${s.yearsTo}): ${s.repository}`,
            );
          }
        }
        return lines.join("\n");
      }
      const lines = [
        `${bold(`Catálogo LATAM · ${countryRaw}`)}${place ? ` (${place})` : ""} ${muted(`· ${items.length} entrada(s)`)}`,
      ];
      for (const it of items) {
        const maturityTag = it.maturity === "probado" ? ok("[PROBADO]") : info("[EXPERIMENTAL]");
        lines.push(
          "",
          `${bold(it.region)} ${maturityTag} ${styleStatus(it.status)} ${muted(`(${it.yearsFrom}-${it.yearsTo})`)}`,
          `  Repositorio: ${it.repository}`,
          `  Nota: ${it.accessNotes}`,
        );
        if (it.parishMatrix) lines.push(`  Jurisdicción: ${it.parishMatrix}`);
        if (it.officialGazette) lines.push(`  Diario oficial: ${it.officialGazette}`);
      }
      if (hasStopSignal) {
        lines.push(
          "",
          `${warn("Regla de ahorro:")} Todas las rutas digitales aplicables están marcadas no_digitalizado/destruido. Cierra la ruta digital y pasa a archivo físico, diario oficial o SUNARP.`,
        );
      }
      return lines.join("\n");
    },
  );
  return 0;
}

function handleList(args: ParsedArgs, outOpts: OutputOptions): number {
  const params = mergeParams<{ country?: string }>(args, ["country"]);
  const countryRaw = asString(params.country)?.toUpperCase() as CountryCode | undefined;
  if (countryRaw && !VALID_COUNTRIES.has(countryRaw)) {
    throw new AppError("INVALID_COUNTRY", {
      name: "InvalidCountryError",
      human: `País no soportado: ${countryRaw}.`,
      hint: "Usa PE, AR, MX, CO o CL.",
      exitCode: 2,
    });
  }

  const items = countryRaw
    ? LATAM_CATALOG.filter((e) => e.country === countryRaw)
    : [...LATAM_CATALOG];

  emitSuccess(
    { total: items.length, items },
    { offlineCatalog: true },
    [
      {
        cmd: "raices catalog check --country PE --place Apurimac --years 1780:1840",
        why: "Probar preflight antes de buscar",
      },
    ],
    outOpts,
    () => {
      const rows = items.map((it) => [
        it.country,
        it.maturity === "probado" ? ok(it.maturity) : info(it.maturity),
        styleStatus(it.status),
        `${it.yearsFrom}-${it.yearsTo}`,
        it.region,
      ]);
      return renderAlignedTable(["Pais", "Nivel", "Estado", "Anos", "Region"], rows, {
        rightAlign: [3],
      });
    },
  );
  return 0;
}
