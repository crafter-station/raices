import type { ParsedArgs } from "../cli/foundation/argv.js";
import { AppError } from "../cli/foundation/error-map.js";
import { bold, muted, ok, warn } from "../cli/platform/style.js";
import { auditArchive } from "../core/dag-checker.js";
import { emitSuccess, type OutputOptions } from "../core/envelope.js";
import { deriveIndependenceGroup } from "../core/grade.js";
import {
  detectPii,
  redactPii,
  sanitizeNextStepArg,
  stripUnsafeControlChars,
  wrapUntrusted,
} from "../core/sanitize.js";
import {
  loadArchive,
  nextSequentialId,
  resolveWorkspaceDir,
  saveArchive,
  storeImageObject,
  validateImageFile,
  withWorkspaceLock,
} from "../core/store.js";
import type { NextStep, Source, SourceKind } from "../core/types.js";
import {
  asString,
  mergeParams,
  renderAlignedTable,
  requireString,
  validateRequestedFields,
} from "./helpers.js";

const VALID_KINDS = new Set<SourceKind>(["imagen", "indice", "oral", "arbol", "aviso_oficial"]);

export function runSource(verb: string, args: ParsedArgs, outOpts: OutputOptions): number {
  switch (verb) {
    case "add":
      return handleAdd(args, outOpts);
    case "list":
      return handleList(args, outOpts);
    default:
      throw new AppError("UNKNOWN_VERB", {
        name: "UnknownVerbError",
        human: `Subcomando desconocido para \`source\`: ${verb || "(vacío)"}.`,
        hint: "Usa `raices source add|list`.",
        exitCode: 2,
      });
  }
}

function handleAdd(args: ParsedArgs, outOpts: OutputOptions): number {
  validateRequestedFields(outOpts.fields, ["source", "piiRedacted", "dryRun"]);
  const params = mergeParams<{
    title?: string;
    kind?: string;
    informant?: string;
    act?: string;
    independenceGroup?: string;
    folio?: string;
    file?: string;
    url?: string;
    date?: string;
    place?: string;
    quote?: string;
    casteQuote?: string;
  }>(args, [
    "title",
    "kind",
    "informant",
    "act",
    "independenceGroup",
    "folio",
    "file",
    "url",
    "date",
    "place",
    "quote",
    "casteQuote",
  ]);

  const rawTitle = stripUnsafeControlChars(
    requireString(params.title, "title", '--title "Bautismo 1905"'),
  );
  const kindRaw = requireString(
    params.kind,
    "kind",
    "--kind imagen|indice|oral|arbol|aviso_oficial",
  ).toLowerCase() as SourceKind;
  if (!VALID_KINDS.has(kindRaw)) {
    throw new AppError("INVALID_SOURCE_KIND", {
      name: "InvalidSourceKindError",
      human: `Tipo de fuente inválido: ${kindRaw}.`,
      hint: "Valores válidos: imagen, indice, oral, arbol, aviso_oficial.",
      exitCode: 2,
    });
  }
  const rawInformant = stripUnsafeControlChars(
    requireString(params.informant, "informant", '--informant "Parroco"'),
  );
  const rawAct = stripUnsafeControlChars(
    requireString(params.act, "act", '--act "Bautismo 1905 F.12"'),
  );
  const rawFolio = asString(params.folio)
    ? stripUnsafeControlChars(asString(params.folio) as string)
    : undefined;
  const filePath = asString(params.file);
  const rawQuote = asString(params.quote)
    ? stripUnsafeControlChars(asString(params.quote) as string)
    : undefined;
  const rawCasteQuote = asString(params.casteQuote)
    ? stripUnsafeControlChars(asString(params.casteQuote) as string)
    : undefined;
  const rawPlace = asString(params.place)
    ? stripUnsafeControlChars(asString(params.place) as string)
    : undefined;
  const rawDate = asString(params.date)
    ? stripUnsafeControlChars(asString(params.date) as string)
    : undefined;
  const rawUrl = asString(params.url)
    ? stripUnsafeControlChars(asString(params.url) as string)
    : undefined;
  const dryRun = Boolean(args.dryRun);

  if (kindRaw === "imagen") {
    if (!filePath) {
      throw new AppError("IMAGE_FILE_REQUIRED", {
        name: "ImageFileRequiredError",
        human:
          "Una fuente `--kind imagen` exige `--file <ruta.jpg|png>` para verificar magic bytes y SHA-256.",
        hint: "Descarga el escaneo primero y pásalo con `--file`, o usa `--kind indice` si solo leíste el índice.",
        exitCode: 2,
      });
    }
    if (!rawFolio || !rawQuote) {
      throw new AppError("IMAGE_CITATION_REQUIRED", {
        name: "ImageCitationRequiredError",
        human: "Una fuente `--kind imagen` exige `--folio` y `--quote` (transcripción literal).",
        hint: 'Agrega `--folio "F.12 N.4" --quote "texto literal leido"`.',
        exitCode: 2,
      });
    }
  }

  const validatedImg = filePath ? validateImageFile(filePath) : undefined;

  const allText = [
    rawTitle,
    rawInformant,
    rawAct,
    rawQuote ?? "",
    rawCasteQuote ?? "",
    rawPlace ?? "",
  ].join(" ");
  const piiHits = detectPii(allText);
  const shouldRedact = kindRaw === "aviso_oficial" && piiHits.length > 0;
  const cleanField = (val: string): string => (shouldRedact ? redactPii(val) : val);

  const finalTitle = cleanField(rawTitle);
  const finalInformant = cleanField(rawInformant);
  const finalAct = cleanField(rawAct);
  const finalQuote = rawQuote ? cleanField(rawQuote) : undefined;
  const finalCasteQuote = rawCasteQuote ? cleanField(rawCasteQuote) : undefined;
  const finalPlace = rawPlace ? cleanField(rawPlace) : undefined;

  const dir = resolveWorkspaceDir(asString(args.dir));

  const result = withWorkspaceLock(dir, () => {
    const archive = loadArchive(dir);
    const id = nextSequentialId("S", Object.keys(archive.sources));
    const actGroup = deriveIndependenceGroup(kindRaw, finalAct, finalInformant);
    const sameSha = validatedImg
      ? Object.values(archive.sources).find((s) => s.sha256 === validatedImg.sha256)
      : undefined;
    const independenceGroup =
      sameSha?.independenceGroup ??
      (asString(params.independenceGroup)
        ? stripUnsafeControlChars(asString(params.independenceGroup) as string)
        : actGroup);

    let sha256: string | undefined = validatedImg?.sha256;
    let objectPath: string | undefined = validatedImg
      ? `objects/${validatedImg.sha256}${validatedImg.ext}`
      : undefined;
    if (filePath && !dryRun) {
      const stored = storeImageObject(dir, filePath);
      sha256 = stored.sha256;
      objectPath = stored.objectPath;
    }

    const source: Source = {
      id,
      title: finalTitle,
      kind: kindRaw,
      informant: finalInformant,
      act: finalAct,
      independenceGroup,
      folio: rawFolio,
      sha256,
      objectPath,
      url: rawUrl,
      date: rawDate,
      place: finalPlace,
      quote: finalQuote ? wrapUntrusted(finalQuote) : undefined,
      casteQuote: finalCasteQuote ? wrapUntrusted(finalCasteQuote) : undefined,
      createdAt: new Date().toISOString(),
    };

    if (!dryRun) {
      archive.sources[id] = source;
      saveArchive(dir, archive, "source.add", `raices source add ${id}`, {
        sourceId: id,
        kind: kindRaw,
        independenceGroup,
        piiRedacted: shouldRedact,
      });
    }

    const audit = auditArchive(archive);
    return {
      source,
      piiRedacted: shouldRedact,
      revision: archive.config.revision,
      weakestLink: audit.weakestLink,
      firstGap: audit.missingParents[0],
    };
  });

  const safeDir = sanitizeNextStepArg(dir);
  const sid = sanitizeNextStepArg(result.source.id);
  const nextSteps: NextStep[] = [];
  if (result.weakestLink) {
    const w = result.weakestLink;
    nextSteps.push({
      cmd: `raices edge add --dir ${safeDir} --child ${sanitizeNextStepArg(w.childId)} --parent ${sanitizeNextStepArg(w.parentId)} --role ${w.role} --source ${sid} --states directa`,
      why: `Reforzar el eslabón más débil (${w.edgeId}, ${w.grade}) con ${result.source.id}`,
    });
  } else if (result.firstGap) {
    const gap = result.firstGap;
    const role = gap.missingRoles[0] ?? "father";
    nextSteps.push({
      cmd: `raices edge add --dir ${safeDir} --child ${sanitizeNextStepArg(gap.personId)} --parent <PARENT_ID> --role ${role} --source ${sid} --states directa`,
      why: `Vincular ${role} faltante de ${gap.personId} con ${result.source.id}`,
    });
  } else {
    nextSteps.push({
      cmd: `raices edge add --dir ${safeDir} --child <CHILD_ID> --parent <PARENT_ID> --role father --source ${sid} --states directa`,
      why: `Vincular una arista hijo -> padre respaldada por ${result.source.id}`,
    });
  }
  if (result.source.kind === "imagen") {
    nextSteps.push({
      cmd: `raices verify blind --dir ${safeDir} --source ${result.source.id} --out /tmp/raices-blind`,
      why: "Preparar paquete anónimo sin EXIF para lectura ciega en otro modelo",
    });
  }

  emitSuccess(
    { source: result.source, piiRedacted: result.piiRedacted, dryRun },
    { revision: result.revision, dryRun },
    nextSteps,
    outOpts,
    () => {
      if (dryRun) {
        return `${warn("[dry-run]")} Se registraría fuente ${bold(result.source.id)} [${result.source.kind}].`;
      }
      const extra = result.piiRedacted ? ` ${warn("(PII redactado automáticamente)")}` : "";
      return `${ok("✓")} +1 fuente ${bold(result.source.id)} [${result.source.kind}] ${result.source.title}${extra}\n  ${muted(`grupo independencia: ${result.source.independenceGroup}`)}`;
    },
  );
  return 0;
}

function handleList(args: ParsedArgs, outOpts: OutputOptions): number {
  const params = mergeParams<{ kind?: string }>(args, ["kind"]);
  const kindFilter = asString(params.kind)?.toLowerCase();
  const dir = resolveWorkspaceDir(asString(args.dir));
  const archive = loadArchive(dir);

  const items = Object.values(archive.sources)
    .sort((a, b) => a.id.localeCompare(b.id))
    .filter((s) => !kindFilter || s.kind === kindFilter);

  const safeDir = sanitizeNextStepArg(dir);
  const nextSteps: NextStep[] = [
    { cmd: `raices edge list --dir ${safeDir}`, why: "Ver qué aristas respalda cada fuente" },
  ];

  emitSuccess(
    { total: items.length, items },
    { revision: archive.config.revision },
    nextSteps,
    outOpts,
    () => {
      if (items.length === 0) return `${ok("✓")} 0 fuentes registradas.`;
      const rows = items.map((s) => [
        bold(s.id),
        s.kind,
        s.title,
        s.folio ?? "-",
        s.independenceGroup,
      ]);
      return renderAlignedTable(["ID", "Tipo", "Titulo", "Folio", "Grupo ind."], rows);
    },
  );
  return 0;
}
