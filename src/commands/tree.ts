import { join, relative, resolve } from "node:path";
import type { ParsedArgs } from "../cli/foundation/argv.js";
import { atomicWrite } from "../cli/foundation/atomic-write.js";
import { beginAudit, finishAudit } from "../cli/foundation/audit-log.js";
import { AppError } from "../cli/foundation/error-map.js";
import { bold, danger, dim, info, muted, ok, warn } from "../cli/platform/style.js";
import { auditArchive } from "../core/dag-checker.js";
import { emitSuccess, type OutputOptions } from "../core/envelope.js";
import { exportFoundBundle } from "../core/export-found.js";
import { exportGedcom7 } from "../core/export-gedcom.js";
import { exportStaticHtml } from "../core/export-html.js";
import { sanitizeNextStepArg } from "../core/sanitize.js";
import {
  computeArchiveStats,
  initArchive,
  loadArchive,
  loadLivingVault,
  resolveWorkspaceDir,
  withWorkspaceLock,
} from "../core/store.js";
import type { NextStep } from "../core/types.js";
import {
  asBoolean,
  asString,
  mergeParams,
  promptInteractiveConsent,
  renderAlignedTable,
  renderAsciiTree,
  requireString,
  styleGrade,
  validateRequestedFields,
} from "./helpers.js";

export async function runTree(
  verb: string,
  args: ParsedArgs,
  outOpts: OutputOptions,
): Promise<number> {
  switch (verb) {
    case "init":
      return handleInit(args, outOpts);
    case "status":
      return handleStatus(args, outOpts);
    case "audit":
      return handleAudit(args, outOpts);
    case "export":
      return handleExport(args, outOpts);
    default:
      throw new AppError("UNKNOWN_VERB", {
        name: "UnknownVerbError",
        human: `Subcomando desconocido para \`tree\`: ${verb || "(vacío)"}.`,
        hint: "Usa `raices tree init|status|audit|export`.",
        exitCode: 2,
      });
  }
}

function handleInit(args: ParsedArgs, outOpts: OutputOptions): number {
  validateRequestedFields(outOpts.fields, [
    "dir",
    "title",
    "privateLivingMode",
    "dryRun",
    "agentPrompt",
  ]);
  const params = mergeParams<{
    title?: string;
    privateLiving?: boolean;
  }>(args, ["title", "privateLiving"]);
  const dir = resolveWorkspaceDir(asString(args.dir));
  const title = asString(params.title) ?? "Mi Archivo Familiar";
  const privateLiving = asBoolean(params.privateLiving) ?? false;
  const dryRun = Boolean(args.dryRun);

  const agentPrompt = `Ejecuta \`raices skills get core\` y entrevístame para empezar mi árbol genealógico en ${dir}.`;
  const nextSteps: NextStep[] = [
    {
      cmd: `raices person add --dir ${sanitizeNextStepArg(dir)} --given "Nombre" --paterno "Apellido1" --materno "Apellido2" --root`,
      why: "Registrar a la persona raíz (Generación 1)",
    },
    {
      cmd: "raices catalog check --country PE --place Lima --years 1900:1950",
      why: "Verificar qué archivos están digitalizados antes de buscar",
    },
  ];

  if (dryRun) {
    emitSuccess(
      { dir, title, privateLivingMode: privateLiving, dryRun: true, agentPrompt },
      { dryRun: true },
      nextSteps,
      outOpts,
      () =>
        `${warn("[dry-run]")} Se inicializaría ${bold(dir)} (${title}, privateLiving=${privateLiving}).\n${muted(agentPrompt)}`,
    );
    return 0;
  }

  initArchive(dir, title, privateLiving);

  emitSuccess(
    { dir, title, privateLivingMode: privateLiving, agentPrompt },
    { revision: 1 },
    nextSteps,
    outOpts,
    () =>
      [
        `${ok("✓")} Archivo genealógico creado en ${bold(dir)}`,
        `${muted("Título:")} ${title} ${dim("·")} ${muted("Bóveda de vivos:")} ${privateLiving ? info("ACTIVA (0o600)") : "estándar (redactada al exportar)"}`,
        "",
        `${bold("Pega esto en tu agente (Claude Code / Codex / fx):")}`,
        `  ${info(agentPrompt)}`,
      ].join("\n"),
  );
  return 0;
}

function handleStatus(args: ParsedArgs, outOpts: OutputOptions): number {
  const params = mergeParams<{ root?: string }>(args, ["root"]);
  const dir = resolveWorkspaceDir(asString(args.dir));
  const archive = loadArchive(dir);
  const rootId = asString(params.root) ?? archive.config.rootPersonId;
  const stats = computeArchiveStats(archive, rootId);
  const report = auditArchive(archive, rootId);

  const nextSteps: NextStep[] = [];
  if (stats.personsCount === 0) {
    nextSteps.push({
      cmd: `raices person add --dir ${sanitizeNextStepArg(dir)} --given "Nombre" --paterno "Paterno" --materno "Materno" --root`,
      why: "Agregar la primera persona raíz",
    });
  } else {
    nextSteps.push({
      cmd: `raices tree audit --dir ${sanitizeNextStepArg(dir)}`,
      why: "Auditar eslabones débiles, fechas y huecos",
    });
    nextSteps.push({
      cmd: `raices tree export --dir ${sanitizeNextStepArg(dir)} --format html`,
      why: "Generar vista HTML redactada lista para compartir",
    });
  }

  emitSuccess(
    {
      dir,
      title: archive.config.title,
      revision: archive.config.revision,
      stats,
      weakestLink: report.weakestLink,
    },
    { revision: archive.config.revision },
    nextSteps,
    outOpts,
    () => {
      const displayVault = loadLivingVault(dir);
      const hasCollaterals = stats.directLine.edgesCount !== stats.edgesCount;
      const gradeSummary = hasCollaterals
        ? `Línea directa (${stats.directLine.edgesCount} aristas): ${styleGrade("G4")}=${stats.directLine.byGrade.G4}  ${styleGrade("G3")}=${stats.directLine.byGrade.G3}  ${styleGrade("G2")}=${stats.directLine.byGrade.G2}  ${styleGrade("G1")}=${stats.directLine.byGrade.G1}  ${styleGrade("G0")}=${stats.directLine.byGrade.G0}  ${muted(`(>=G2: ${stats.directLine.documentedPct}% · total archivo: ${stats.documentedPct}%)`)}`
        : `Grados: ${styleGrade("G4")}=${stats.byGrade.G4}  ${styleGrade("G3")}=${stats.byGrade.G3}  ${styleGrade("G2")}=${stats.byGrade.G2}  ${styleGrade("G1")}=${stats.byGrade.G1}  ${styleGrade("G0")}=${stats.byGrade.G0}  ${muted(`(evidencia >=G2: ${stats.documentedPct}%)`)}`;
      const lines = [
        `${bold(archive.config.title)} ${muted(`(rev ${archive.config.revision})`)}`,
        `${bold(String(stats.personsCount))} personas (${stats.livingCount} vivas) · ${bold(String(stats.edgesCount))} aristas · ${bold(String(stats.sourcesCount))} fuentes · ${bold(String(stats.maxGeneration))} gen`,
        gradeSummary,
      ];
      if (report.weakestLink) {
        lines.push(
          `${warn("!")} Eslabón más débil: ${bold(report.weakestLink.edgeId)} [${styleGrade(report.weakestLink.grade)}] ${report.weakestLink.childName} <- ${report.weakestLink.parentName} (${report.weakestLink.ancestorsBehind} detrás)`,
        );
      }
      lines.push("", renderAsciiTree(archive, rootId, displayVault));
      return lines.join("\n");
    },
  );
  return 0;
}

function handleAudit(args: ParsedArgs, outOpts: OutputOptions): number {
  const params = mergeParams<{ root?: string; strict?: boolean }>(args, ["root", "strict"]);
  const dir = resolveWorkspaceDir(asString(args.dir));
  const archive = loadArchive(dir);
  const rootId = asString(params.root) ?? archive.config.rootPersonId;
  const strict = asBoolean(params.strict) ?? false;
  const report = auditArchive(archive, rootId);

  const nextSteps: NextStep[] = [];
  if (report.weakestLink) {
    nextSteps.push({
      cmd: `raices person get ${sanitizeNextStepArg(report.weakestLink.parentId)} --dir ${sanitizeNextStepArg(dir)}`,
      why: `Inspeccionar el eslabón más débil (${report.weakestLink.edgeId}, ${report.weakestLink.grade})`,
    });
  }
  const firstGap = report.missingParents[0];
  if (firstGap) {
    nextSteps.push({
      cmd: `raices catalog list --country PE`,
      why: `Verificar cobertura digital antes de buscar padres de ${firstGap.personId} (Gen ${firstGap.generation})`,
    });
  }
  nextSteps.push({
    cmd: `raices tree export --dir ${sanitizeNextStepArg(dir)} --format found`,
    why: "Exportar paquete redactado para Found / visores",
  });

  emitSuccess(report, { strict, revision: archive.config.revision }, nextSteps, outOpts, () => {
    const lines: string[] = [
      `${bold("Auditoría genealógica")} ${muted(`(raíz: ${report.rootPersonId ?? "ninguna"})`)}`,
      `${report.ancestorsCount} ancestros · ${report.edgesAudited} aristas · ${report.weakLinks.length} por debajo de G3 · ${report.cycles.length + report.chronologyErrors.length} errores críticos`,
    ];

    if (report.cycles.length > 0) {
      lines.push("", danger("Ciclos detectados:"));
      for (const c of report.cycles) lines.push(`  - ${c}`);
    }
    if (report.chronologyErrors.length > 0) {
      lines.push("", danger("Errores cronológicos:"));
      for (const e of report.chronologyErrors) lines.push(`  - ${e}`);
    }
    if (report.chronologyWarnings.length > 0) {
      lines.push("", warn("Tensiones cronológicas (bloquean G4):"));
      for (const w of report.chronologyWarnings) lines.push(`  - ${w}`);
    }
    if (report.piiWarnings.length > 0) {
      lines.push("", warn(`Alertas PII (${report.piiWarnings.length}):`));
      for (const p of report.piiWarnings.slice(0, 5)) {
        lines.push(`  - ${p.entityType} ${p.entityId} [${p.kind}]: ${p.sample}`);
      }
    }
    if (report.weakLinks.length > 0) {
      lines.push("", bold("Eslabones débiles (más cercanos primero):"));
      const rows = report.weakLinks
        .slice(0, 10)
        .map((w) => [
          w.edgeId,
          `G${w.generationFrom}->G${w.generationTo}`,
          styleGrade(w.grade),
          String(w.ancestorsBehind),
          `${w.childId} <- ${w.parentId} (${w.parentName})`,
        ]);
      lines.push(
        renderAlignedTable(["Arista", "Gen", "Grado", "Detras", "Vinculo"], rows, {
          rightAlign: [3],
        }),
      );
    } else {
      lines.push("", `${ok("✓")} Todas las aristas auditadas alcanzan G3 o superior.`);
    }
    if (report.missingParents.length > 0) {
      lines.push("", bold("Huecos más cercanos:"));
      for (const g of report.missingParents.slice(0, 3)) {
        lines.push(
          `  - Gen ${g.generation} ${bold(g.personId)} ${g.personName}: falta ${g.missingRoles.join(" y ")}${g.placeHint ? ` (${g.placeHint})` : ""}`,
        );
      }
    }
    return lines.join("\n");
  });

  if (!report.passed) return 2;
  if (strict && (report.chronologyWarnings.length > 0 || report.piiWarnings.length > 0)) return 2;
  return 0;
}

async function handleExport(args: ParsedArgs, outOpts: OutputOptions): Promise<number> {
  validateRequestedFields(outOpts.fields, [
    "format",
    "outPath",
    "bytes",
    "privacyMode",
    "livingRedactedCount",
    "dryRun",
  ]);
  const params = mergeParams<{
    format?: string;
    out?: string;
    root?: string;
    includeLiving?: boolean;
  }>(args, ["format", "out", "root", "includeLiving"]);

  const format = requireString(
    params.format,
    "format",
    "--format found|gedcom7|html",
  ).toLowerCase();
  if (format !== "found" && format !== "gedcom7" && format !== "html") {
    throw new AppError("INVALID_FORMAT", {
      name: "InvalidFormatError",
      human: `Formato no soportado: ${format}.`,
      hint: "Usa `--format found`, `--format gedcom7` o `--format html`.",
      exitCode: 2,
    });
  }

  const dir = resolveWorkspaceDir(asString(args.dir));
  const archive = loadArchive(dir);
  const vault = loadLivingVault(dir);
  const rootId = asString(params.root) ?? archive.config.rootPersonId;
  const includeLiving = asBoolean(params.includeLiving) ?? false;
  const dryRun = Boolean(args.dryRun);

  if (includeLiving && !dryRun) {
    const answer = await promptInteractiveConsent(
      "ADVERTENCIA: vas a exportar nombres de personas VIVAS. Escribe INCLUIR VIVOS para confirmar: ",
      {
        nonInteractive: Boolean(outOpts.json),
        reason:
          "Esta acción expone datos de personas vivas y exige confirmación humana interactiva en una TTY real (sin `--json`).",
        hint: "Ejecuta el comando en tu terminal sin `--json` o quita `--include-living` para exportar redactado.",
      },
    );
    if (answer !== "INCLUIR VIVOS") {
      throw new AppError("CONSENT_DECLINED", {
        name: "ConsentDeclinedError",
        human: "Exportación con personas vivas cancelada por falta de confirmación exacta.",
        hint: "Ejecuta sin `--include-living` para exportar en modo público redactado.",
        exitCode: 2,
      });
    }
  }

  let content: string;
  let ext: string;
  if (format === "found") {
    content = `${JSON.stringify(exportFoundBundle(archive, { includeLiving, rootId, vault }), null, 2)}\n`;
    ext = "found.json";
  } else if (format === "gedcom7") {
    content = exportGedcom7(archive, { includeLiving, rootId, vault });
    ext = "ged";
  } else {
    content = exportStaticHtml(archive, { includeLiving, rootId, vault });
    ext = "html";
  }

  const outPath = asString(params.out)
    ? resolve(asString(params.out) as string)
    : join(dir, `arbol.${ext}`);
  const relOut = relative(dir, outPath).replace(/\\/g, "/");
  if (
    relOut === "archive.json" ||
    relOut === ".raices.lock" ||
    relOut.startsWith("vault/") ||
    relOut.startsWith("audit/") ||
    relOut.startsWith("objects/") ||
    relOut.startsWith("research-log/")
  ) {
    throw new AppError("RESERVED_OUTPUT_PATH", {
      name: "ReservedOutputPathError",
      human: `La ruta de salida ${outPath} apunta a un archivo interno reservado del archivo genealógico.`,
      hint: "Elige una ruta externa o en la raíz del proyecto (ej. --out ./export.html).",
      exitCode: 2,
    });
  }
  const livingCount = Object.values(archive.persons).filter((p) => p.living).length;
  const livingRedactedCount = includeLiving ? 0 : livingCount;
  const bytes = Buffer.byteLength(content, "utf8");
  const privacyMode = includeLiving ? "owner-local-living" : "public-strict";

  const nextSteps: NextStep[] =
    format === "found"
      ? [
          {
            cmd: `raices tree export --dir ${sanitizeNextStepArg(dir)} --format html`,
            why: "Generar también un HTML de 1 archivo para compartir",
          },
        ]
      : [
          {
            cmd: `raices tree audit --dir ${sanitizeNextStepArg(dir)} --strict`,
            why: "Verificar 0 alertas PII antes de compartir",
          },
        ];

  if (dryRun) {
    emitSuccess(
      { format, outPath, bytes, privacyMode, livingRedactedCount, dryRun: true },
      { dryRun: true },
      nextSteps,
      outOpts,
      () =>
        `${warn("[dry-run]")} Se exportarían ${bytes} bytes (${format}, ${privacyMode}, ${livingRedactedCount} vivos redactados) a ${bold(outPath)}.`,
    );
    return 0;
  }

  withWorkspaceLock(dir, () => {
    const auditDir = join(dir, "audit");
    const auditMeta = { outPath, privacyMode, bytes, livingRedactedCount };
    const auditId = beginAudit(auditDir, {
      kind: "tree.export",
      command: `raices tree export --format ${format}`,
      meta: auditMeta,
    });
    try {
      atomicWrite(outPath, content, { mode: includeLiving ? 0o600 : 0o644 });
      finishAudit(
        auditDir,
        auditId,
        { kind: "tree.export", command: `raices tree export --format ${format}`, meta: auditMeta },
        "ok",
      );
    } catch (err) {
      finishAudit(
        auditDir,
        auditId,
        {
          kind: "tree.export",
          command: `raices tree export --format ${format}`,
          meta: { ...auditMeta, error: err instanceof Error ? err.message : String(err) },
        },
        "error",
      );
      throw err;
    }
  });

  emitSuccess(
    { format, outPath, bytes, privacyMode, livingRedactedCount },
    { revision: archive.config.revision },
    nextSteps,
    outOpts,
    () =>
      [
        `${ok("✓")} Exportado (${bold(format)}) -> ${bold(outPath)} (${bytes} bytes)`,
        `${muted("Privacidad:")} ${privacyMode} ${dim("·")} ${muted(`personas vivas redactadas: ${livingRedactedCount}`)}`,
      ].join("\n"),
  );
  return 0;
}
