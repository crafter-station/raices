import { createHash, randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, realpathSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import type { ParsedArgs } from "../cli/foundation/argv.js";
import { atomicWrite, atomicWriteJson } from "../cli/foundation/atomic-write.js";
import { AppError } from "../cli/foundation/error-map.js";
import { bold, muted, ok, warn } from "../cli/platform/style.js";
import { emitSuccess, type OutputOptions } from "../core/envelope.js";
import { stripImageMetadata } from "../core/exif.js";
import {
  computeEdgeGrade,
  extractModelFamily,
  isSameModelFamily,
  isValidDirectImageSource,
} from "../core/grade.js";
import { sanitizeNextStepArg, wrapUntrusted } from "../core/sanitize.js";
import {
  loadArchive,
  loadLivingVault,
  resolveWorkspaceDir,
  saveArchive,
  withWorkspaceLock,
} from "../core/store.js";
import type { BlindVerdict, NextStep } from "../core/types.js";
import {
  asString,
  asStringArray,
  mergeParams,
  requireString,
  styleGrade,
  validateRequestedFields,
} from "./helpers.js";

const VALID_VERDICTS = new Set<BlindVerdict>(["agrees", "disagrees", "unclear"]);
const SAFE_OBJECT_PATH = /^objects\/[a-f0-9]{64}\.(?:jpg|png)$/;

export function runVerify(verb: string, args: ParsedArgs, outOpts: OutputOptions): number {
  switch (verb) {
    case "blind":
      return handleBlind(args, outOpts);
    case "record":
      return handleRecord(args, outOpts);
    default:
      throw new AppError("UNKNOWN_VERB", {
        name: "UnknownVerbError",
        human: `Subcomando desconocido para \`verify\`: ${verb || "(vacío)"}.`,
        hint: "Usa `raices verify blind|record`.",
        exitCode: 2,
      });
  }
}

function handleBlind(args: ParsedArgs, outOpts: OutputOptions): number {
  validateRequestedFields(outOpts.fields, [
    "outDir",
    "keyPath",
    "files",
    "readerPrompt",
    "metadataStripped",
    "dryRun",
  ]);
  const params = mergeParams<{
    source?: string | string[];
    out?: string;
    key?: string;
  }>(args, ["source", "out", "key"]);

  const sourceIds = asStringArray(params.source);
  if (sourceIds.length === 0) {
    throw new AppError("MISSING_REQUIRED", {
      name: "MissingRequiredError",
      human: "Falta `--source <S-001>` para preparar el paquete de lectura ciega.",
      hint: "Ejemplo: `raices verify blind --source S-001 --out /tmp/blind-set`.",
      exitCode: 2,
    });
  }

  const outDir = resolve(requireString(params.out, "out", "--out /tmp/raices-blind"));
  const dir = resolveWorkspaceDir(asString(args.dir));
  const keyPath = resolve(
    asString(params.key) ?? join(dir, "audit", `blind-key-${Date.now()}.json`),
  );
  const relKey = relative(outDir, keyPath);
  if (relKey === "" || !relKey.startsWith("..")) {
    throw new AppError("KEY_INSIDE_OUT", {
      name: "KeyInsideOutError",
      human: "El archivo `--key` debe vivir FUERA de la carpeta `--out` que verá el lector ciego.",
      hint: "Omite `--key` para guardarlo en `<dir>/audit/` o elige otra ruta externa.",
      exitCode: 2,
    });
  }

  if (existsSync(outDir) && readdirSync(outDir).length > 0) {
    throw new AppError("OUT_DIR_NOT_EMPTY", {
      name: "OutDirNotEmptyError",
      human: `La carpeta destino ${outDir} no está vacía.`,
      hint: "Usa una carpeta nueva/vacía para no mezclar paquetes ciegos.",
      exitCode: 2,
    });
  }

  const archive = loadArchive(dir);
  const dryRun = Boolean(args.dryRun);
  const objectsRoot = existsSync(join(dir, "objects"))
    ? realpathSync(join(dir, "objects"))
    : resolve(dir, "objects");

  const items: { sourceId: string; ext: ".jpg" | ".png"; cleaned: Buffer; sha256: string }[] = [];
  for (const sid of sourceIds) {
    const src = archive.sources[sid];
    if (!src) {
      throw new AppError("SOURCE_NOT_FOUND", {
        name: "SourceNotFoundError",
        human: `No existe la fuente ${sid}.`,
        hint: `Lista fuentes con \`raices source list --dir ${dir}\`.`,
        exitCode: 2,
      });
    }
    if (!src.objectPath || !SAFE_OBJECT_PATH.test(src.objectPath.replace(/\\/g, "/"))) {
      throw new AppError("INVALID_OBJECT_PATH", {
        name: "InvalidObjectPathError",
        human: `La ruta de objeto de ${sid} es inválida o insegura.`,
        hint: "Solo se aceptan imágenes almacenadas en objects/<sha256>.(jpg|png).",
        exitCode: 2,
      });
    }
    const imgPath = join(dir, src.objectPath);
    if (!existsSync(imgPath)) {
      throw new AppError("OBJECT_MISSING", {
        name: "ObjectMissingError",
        human: `Falta el archivo físico ${imgPath} de la fuente ${sid}.`,
        hint: "Verifica la carpeta objects/ del archivo.",
        exitCode: 1,
      });
    }
    const realImg = realpathSync(imgPath);
    const relToObjects = relative(objectsRoot, realImg);
    if (relToObjects.startsWith("..") || relToObjects === "") {
      throw new AppError("OBJECT_PATH_TRAVERSAL", {
        name: "ObjectPathTraversalError",
        human: `La imagen de ${sid} apunta fuera de objects/.`,
        hint: "Registra la fuente nuevamente con `raices source add --kind imagen --file ...`.",
        exitCode: 2,
      });
    }
    const raw = readFileSync(realImg);
    const actualSha = createHash("sha256").update(raw).digest("hex");
    if (src.sha256 && actualSha !== src.sha256) {
      throw new AppError("OBJECT_HASH_MISMATCH", {
        name: "ObjectHashMismatchError",
        human: `El hash SHA-256 del archivo en disco no coincide con la fuente ${sid}.`,
        hint: "El archivo en objects/ fue alterado o corrompido.",
        exitCode: 1,
      });
    }
    const { data, ext } = stripImageMetadata(raw);
    items.push({ sourceId: sid, ext, cleaned: data, sha256: actualSha });
  }

  for (let i = items.length - 1; i > 0; i--) {
    const j = randomBytes(4).readUInt32BE(0) % (i + 1);
    const tmp = items[i];
    const swap = items[j];
    if (tmp && swap) {
      items[i] = swap;
      items[j] = tmp;
    }
  }

  const keyMap: Record<string, { sourceId: string; sha256: string }> = {};
  const files: string[] = [];
  items.forEach((it, idx) => {
    const neutralName = `${String(idx + 1).padStart(2, "0")}${it.ext}`;
    keyMap[neutralName] = { sourceId: it.sourceId, sha256: it.sha256 };
    files.push(join(outDir, neutralName));
    if (!dryRun) {
      mkdirSync(outDir, { recursive: true });
      atomicWrite(join(outDir, neutralName), it.cleaned, { mode: 0o644 });
    }
  });

  if (!dryRun) {
    atomicWriteJson(keyPath, { createdAt: new Date().toISOString(), map: keyMap }, { mode: 0o600 });
  }

  const readerPrompt =
    "Lee estas imágenes manuscritas sin contexto previo. Transcribe literalmente nombres, apellidos, padres, fechas, lugar y notas marginales. Señala cada letra dudosa con [?].";

  const safeDir = sanitizeNextStepArg(dir);
  const firstSid = sanitizeNextStepArg(sourceIds[0] ?? "S-001");
  const linkedEdges = Object.values(archive.edges).filter((e) =>
    e.evidence.some((ev) => sourceIds.includes(ev.sourceId)),
  );
  const nextSteps: NextStep[] =
    linkedEdges.length > 0
      ? linkedEdges.slice(0, 2).map((edge) => {
          const matchingSid =
            edge.evidence.find((ev) => sourceIds.includes(ev.sourceId))?.sourceId ?? firstSid;
          return {
            cmd: `raices verify record --dir ${safeDir} --child ${sanitizeNextStepArg(edge.childId)} --parent ${sanitizeNextStepArg(edge.parentId)} --source ${sanitizeNextStepArg(matchingSid)} --author-model <author-provider/model> --reader-model <other-provider/model> --reading "<transcripcion>" --verdict agrees`,
            why: `Registrar el veredicto de otra familia para ${edge.id} (${edge.childId} -> ${edge.parentId})`,
          };
        })
      : [
          {
            cmd: `raices verify record --dir ${safeDir} --child <CHILD_ID> --parent <PARENT_ID> --source ${firstSid} --author-model <author-provider/model> --reader-model <other-provider/model> --reading "<transcripcion>" --verdict agrees`,
            why: "Registrar el veredicto del modelo de otra familia tras la lectura ciega",
          },
        ];

  emitSuccess(
    { outDir, keyPath, files, readerPrompt, metadataStripped: true, dryRun },
    { dryRun },
    nextSteps,
    outOpts,
    () =>
      dryRun
        ? `${warn("[dry-run]")} Se copiarían ${files.length} imagen(es) sin EXIF a ${bold(outDir)}.`
        : [
            `${ok("✓")} Paquete ciego listo en ${bold(outDir)} (${files.length} archivo(s), EXIF/metadatos eliminados)`,
            `${muted("Mapa de claves (privado):")} ${keyPath}`,
            `${bold("Prompt para el lector de otra familia:")}`,
            `  ${readerPrompt}`,
          ].join("\n"),
  );
  return 0;
}

function handleRecord(args: ParsedArgs, outOpts: OutputOptions): number {
  validateRequestedFields(outOpts.fields, ["edge", "attestation", "dryRun"]);
  const params = mergeParams<{
    child?: string;
    parent?: string;
    source?: string;
    authorModel?: string;
    readerModel?: string;
    reading?: string;
    verdict?: string;
  }>(args, ["child", "parent", "source", "authorModel", "readerModel", "reading", "verdict"]);

  const childId = requireString(params.child, "child", "--child P-001");
  const parentId = requireString(params.parent, "parent", "--parent P-002");
  const sourceId = requireString(params.source, "source", "--source S-001");
  const authorModel = requireString(
    params.authorModel,
    "author-model",
    '--author-model "google/gemini-4-neon"',
  );
  const readerModel = requireString(
    params.readerModel,
    "reader-model",
    '--reader-model "anthropic/claude-opus-5.6"',
  );
  const reading = requireString(params.reading, "reading", '--reading "hija legitima de..."');
  const verdict = requireString(
    params.verdict,
    "verdict",
    "--verdict agrees|disagrees|unclear",
  ).toLowerCase() as BlindVerdict;

  if (!VALID_VERDICTS.has(verdict)) {
    throw new AppError("INVALID_VERDICT", {
      name: "InvalidVerdictError",
      human: `Veredicto inválido: ${verdict}.`,
      hint: "Usa `agrees`, `disagrees` o `unclear`.",
      exitCode: 2,
    });
  }

  const authorFam = extractModelFamily(authorModel);
  const readerFam = extractModelFamily(readerModel);
  if (authorFam === "unknown" || readerFam === "unknown") {
    throw new AppError("UNKNOWN_MODEL_FAMILY", {
      name: "UnknownModelFamilyError",
      human: `No se pudo identificar la familia del modelo (${authorModel} / ${readerModel}).`,
      hint: "Usa identificadores reconocibles (anthropic/claude-*, openai/gpt-*, google/gemini-*, deepseek/*).",
      exitCode: 2,
    });
  }
  if (isSameModelFamily(authorModel, readerModel)) {
    throw new AppError("SAME_MODEL_FAMILY", {
      name: "SameModelFamilyError",
      human: `Lectura ciega rechazada: ${authorModel} y ${readerModel} pertenecen a la misma familia (${authorFam}).`,
      hint: "Usa un modelo de otro proveedor (ej. anthropic vs openai vs google).",
      exitCode: 2,
    });
  }

  const dryRun = Boolean(args.dryRun);
  const dir = resolveWorkspaceDir(asString(args.dir));

  const outcome = withWorkspaceLock(dir, () => {
    const archive = loadArchive(dir);
    const vault = archive.config.privateLivingMode ? loadLivingVault(dir) : undefined;
    const edge = Object.values(archive.edges).find(
      (e) => e.childId === childId && e.parentId === parentId,
    );
    if (!edge) {
      throw new AppError("EDGE_NOT_FOUND", {
        name: "EdgeNotFoundError",
        human: `No existe la arista ${childId} <- ${parentId}.`,
        hint: `Crea primero la arista con \`raices edge add --dir ${dir} ...\`.`,
        exitCode: 2,
      });
    }
    const src = archive.sources[sourceId];
    if (!src) {
      throw new AppError("SOURCE_NOT_FOUND", {
        name: "SourceNotFoundError",
        human: `No existe la fuente ${sourceId}.`,
        hint: "Verifica el ID con `raices source list`.",
        exitCode: 2,
      });
    }
    if (!isValidDirectImageSource(src)) {
      throw new AppError("BLIND_REQUIRES_IMAGE", {
        name: "BlindRequiresImageError",
        human: `La fuente ${sourceId} no es una imagen primaria íntegra (con sha256, folio y cita literal).`,
        hint: "La lectura ciega solo aplica sobre imágenes registradas con `--kind imagen --file ...`.",
        exitCode: 2,
      });
    }
    const linkedDirect = edge.evidence.some(
      (ev) => ev.sourceId === sourceId && ev.statesParentage === "directa",
    );
    if (!linkedDirect) {
      throw new AppError("SOURCE_NOT_LINKED_TO_EDGE", {
        name: "SourceNotLinkedToEdgeError",
        human: `La fuente ${sourceId} no respalda directamente la arista ${edge.id}.`,
        hint: `Vincula primero ${sourceId} a la arista con \`raices edge add --child ${childId} --parent ${parentId} --source ${sourceId} --states directa\`.`,
        exitCode: 2,
      });
    }

    const updated = structuredClone(edge);
    const now = new Date().toISOString();
    updated.blindChecks.push({
      sourceId,
      sha256: src.sha256,
      authorModel,
      readerModel,
      verdict,
      reading: wrapUntrusted(reading),
      attestation: "autodeclarado",
      verifiedAt: now,
    });

    if (verdict === "disagrees") {
      updated.conflicts.push({
        id: `C-${updated.conflicts.length + 1}`,
        description: `Desacuerdo en lectura ciega (${readerModel} vs ${authorModel}) sobre ${sourceId}. Requiere revisión humana ampliando la imagen.`,
        resolved: false,
        createdAt: now,
      });
    }

    const computed = computeEdgeGrade(updated, archive.sources, archive.persons, vault);
    updated.grade = computed.grade;
    updated.gradeReasons = computed.reasons;
    updated.updatedAt = now;

    if (!dryRun) {
      archive.edges[updated.id] = updated;
      saveArchive(
        dir,
        archive,
        "verify.record",
        `raices verify record ${updated.id}`,
        {
          edgeId: updated.id,
          sourceId,
          sha256: src.sha256,
          authorModel,
          readerModel,
          verdict,
          grade: updated.grade,
          attestation: "autodeclarado",
        },
        vault,
      );
    }

    return { edge: updated, revision: archive.config.revision };
  });

  const safeDir = sanitizeNextStepArg(dir);
  emitSuccess(
    { edge: outcome.edge, attestation: "autodeclarado", dryRun },
    { revision: outcome.revision, dryRun },
    [
      {
        cmd: `raices tree audit --dir ${safeDir}`,
        why: "Confirmar el estado actualizado del árbol",
      },
    ],
    outOpts,
    () =>
      dryRun
        ? `${warn("[dry-run]")} Arista ${bold(outcome.edge.id)} quedaría en [${styleGrade(outcome.edge.grade)}].`
        : `${ok("✓")} Lectura ciega registrada (${verdict}, autodeclarado) -> ${bold(outcome.edge.id)} [${styleGrade(outcome.edge.grade)}]`,
  );
  return 0;
}
