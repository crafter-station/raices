import type { ParsedArgs } from "../cli/foundation/argv.js";
import { AppError } from "../cli/foundation/error-map.js";
import { bold, muted, ok, warn } from "../cli/platform/style.js";
import { wouldCreateCycle } from "../core/dag-checker.js";
import { emitSuccess, type OutputOptions } from "../core/envelope.js";
import { checkEdgeChronology, compareGrades, computeEdgeGrade } from "../core/grade.js";
import { sanitizeNextStepArg, stripUnsafeControlChars } from "../core/sanitize.js";
import {
  computeArchiveStats,
  formatPersonName,
  loadArchive,
  loadLivingVault,
  nextSequentialId,
  resolveWorkspaceDir,
  saveArchive,
  withWorkspaceLock,
} from "../core/store.js";
import type {
  ControlStatus,
  Edge,
  EdgeKind,
  Grade,
  NextStep,
  ParentageStatement,
  ParentRole,
  Person,
} from "../core/types.js";
import {
  asRepeatedStringArray,
  asString,
  formatDeltaLine,
  mergeParams,
  renderAlignedTable,
  requireString,
  styleGrade,
  validateRequestedFields,
} from "./helpers.js";

const VALID_ROLES = new Set<ParentRole>(["father", "mother"]);
const VALID_KINDS = new Set<EdgeKind>(["biologica", "legal", "adoptiva"]);
const VALID_STATES = new Set<ParentageStatement>(["directa", "indirecta", "no"]);
const VALID_CONTROL = new Set<ControlStatus>(["ok", "inconcluso", "rival_encontrado"]);
const VALID_GRADES = new Set<Grade>(["G0", "G1", "G2", "G3", "G4"]);

export function runEdge(verb: string, args: ParsedArgs, outOpts: OutputOptions): number {
  switch (verb) {
    case "add":
      return handleAdd(args, outOpts);
    case "list":
      return handleList(args, outOpts);
    case "resolve":
      return handleResolve(args, outOpts);
    default:
      throw new AppError("UNKNOWN_VERB", {
        name: "UnknownVerbError",
        human: `Subcomando desconocido para \`edge\`: ${verb || "(vacío)"}.`,
        hint: "Usa `raices edge add|list|resolve`.",
        exitCode: 2,
      });
  }
}

function handleAdd(args: ParsedArgs, outOpts: OutputOptions): number {
  if (args.grade !== undefined || args.verified !== undefined) {
    throw new AppError("GRADE_IS_COMPUTED", {
      name: "GradeIsComputedError",
      human:
        "El campo `grade`/`verified` es calculado por el CLI y no puede escribirse manualmente.",
      hint: "Quita `--grade`/`--verified` y aporta evidencia real con `--source` y `--states`.",
      exitCode: 2,
    });
  }

  validateRequestedFields(outOpts.fields, ["edge", "updated", "stats", "dryRun"]);

  const params = mergeParams<{
    child?: string;
    parent?: string;
    role?: string;
    kind?: string;
    source?: string;
    states?: string;
    controlSummary?: string;
    controlStatus?: string;
    conflict?: string | string[];
  }>(args, [
    "child",
    "parent",
    "role",
    "kind",
    "source",
    "states",
    "controlSummary",
    "controlStatus",
    "conflict",
  ]);

  const childId = requireString(params.child, "child", "--child P-001");
  const parentId = requireString(params.parent, "parent", "--parent P-002");
  const role = requireString(
    params.role,
    "role",
    "--role father|mother",
  ).toLowerCase() as ParentRole;
  if (!VALID_ROLES.has(role)) {
    throw new AppError("INVALID_ROLE", {
      name: "InvalidRoleError",
      human: `Rol parental inválido: ${role}.`,
      hint: "Usa `--role father` o `--role mother`.",
      exitCode: 2,
    });
  }

  const kind = (asString(params.kind) ?? "biologica").toLowerCase() as EdgeKind;
  if (!VALID_KINDS.has(kind)) {
    throw new AppError("INVALID_EDGE_KIND", {
      name: "InvalidEdgeKindError",
      human: `Tipo de vínculo inválido: ${kind}.`,
      hint: "Usa `biologica`, `legal` o `adoptiva`.",
      exitCode: 2,
    });
  }

  const sourceId = requireString(params.source, "source", "--source S-001");
  const states = requireString(
    params.states,
    "states",
    "--states directa|indirecta|no",
  ).toLowerCase() as ParentageStatement;
  if (!VALID_STATES.has(states)) {
    throw new AppError("INVALID_STATES", {
      name: "InvalidStatesError",
      human: `Valor inválido para --states: ${states}.`,
      hint: "Usa `directa`, `indirecta` o `no`.",
      exitCode: 2,
    });
  }

  const controlSummary = asString(params.controlSummary);
  const controlStatusRaw = asString(params.controlStatus)?.toLowerCase() as
    ControlStatus | undefined;
  if (controlSummary && !controlStatusRaw) {
    throw new AppError("CONTROL_STATUS_REQUIRED", {
      name: "ControlStatusRequiredError",
      human: "Al pasar `--control-summary` debes indicar explícitamente `--control-status`.",
      hint: "Usa `--control-status ok|inconcluso|rival_encontrado`.",
      exitCode: 2,
    });
  }
  if (controlStatusRaw && !VALID_CONTROL.has(controlStatusRaw)) {
    throw new AppError("INVALID_CONTROL_STATUS", {
      name: "InvalidControlStatusError",
      human: `Estado de control inválido: ${controlStatusRaw}.`,
      hint: "Usa `ok`, `inconcluso` o `rival_encontrado`.",
      exitCode: 2,
    });
  }
  const conflictTexts = asRepeatedStringArray(params.conflict);
  const dryRun = Boolean(args.dryRun);
  const dir = resolveWorkspaceDir(asString(args.dir));

  const outcome = withWorkspaceLock(dir, () => {
    const archive = loadArchive(dir);
    const vault = archive.config.privateLivingMode ? loadLivingVault(dir) : undefined;
    const child = archive.persons[childId];
    const parent = archive.persons[parentId];
    const source = archive.sources[sourceId];

    if (!child) {
      throw new AppError("CHILD_NOT_FOUND", {
        name: "ChildNotFoundError",
        human: `No existe la persona hijo/a: ${childId}.`,
        hint: `Ejecuta \`raices person list --dir ${dir}\` para ver los IDs.`,
        exitCode: 2,
      });
    }
    if (!parent) {
      throw new AppError("PARENT_NOT_FOUND", {
        name: "ParentNotFoundError",
        human: `No existe el progenitor: ${parentId}.`,
        hint: `Ejecuta \`raices person list --dir ${dir}\` para ver los IDs.`,
        exitCode: 2,
      });
    }
    if (!source) {
      throw new AppError("SOURCE_NOT_FOUND", {
        name: "SourceNotFoundError",
        human: `No existe la fuente: ${sourceId}.`,
        hint: `Regístrala primero con \`raices source add --dir ${dir} ...\`.`,
        exitCode: 2,
      });
    }

    const existing = Object.values(archive.edges).find(
      (e) => e.childId === childId && e.parentId === parentId,
    );

    if (!existing && wouldCreateCycle(archive, childId, parentId)) {
      throw new AppError("CYCLE_DETECTED", {
        name: "CycleDetectedError",
        human: `El vínculo ${childId} <- ${parentId} crearía un ciclo genealógico.`,
        hint: "Revisa la dirección `--child` (descendiente) y `--parent` (ancestro).",
        exitCode: 2,
      });
    }

    const chrono = checkEdgeChronology(child, parent, role, vault);
    if (chrono.impossible.length > 0) {
      throw new AppError("IMPOSSIBLE_CHRONOLOGY", {
        name: "ImpossibleChronologyError",
        human: chrono.impossible[0] ?? "Cronología imposible en la arista.",
        hint: "Corrige las fechas de nacimiento/defunción o verifica si son homónimos.",
        exitCode: 2,
      });
    }

    const before = computeArchiveStats(archive);
    const now = new Date().toISOString();
    const target: Edge = existing
      ? structuredClone(existing)
      : {
          id: nextSequentialId("E", Object.keys(archive.edges)),
          childId,
          parentId,
          role,
          kind,
          evidence: [],
          controls: [],
          blindChecks: [],
          conflicts: [],
          grade: "G0",
          gradeReasons: [],
          createdAt: now,
          updatedAt: now,
        };

    const existingEvIdx = target.evidence.findIndex((ev) => ev.sourceId === sourceId);
    if (existingEvIdx >= 0) {
      target.evidence[existingEvIdx] = { sourceId, statesParentage: states, addedAt: now };
    } else {
      target.evidence.push({ sourceId, statesParentage: states, addedAt: now });
    }

    if (controlSummary && controlStatusRaw) {
      target.controls.push({
        summary: stripUnsafeControlChars(controlSummary),
        status: controlStatusRaw,
        checkedAt: now,
      });
      if (controlStatusRaw === "rival_encontrado") {
        target.conflicts.push({
          id: `C-${target.conflicts.length + 1}`,
          description: `Control encontró rival: ${stripUnsafeControlChars(controlSummary)}`,
          resolved: false,
          createdAt: now,
        });
      }
    }
    for (const c of conflictTexts) {
      target.conflicts.push({
        id: `C-${target.conflicts.length + 1}`,
        description: stripUnsafeControlChars(c),
        resolved: false,
        createdAt: now,
      });
    }

    const competingBio =
      kind === "biologica"
        ? Object.values(archive.edges).filter(
            (e) =>
              e.id !== target.id &&
              e.childId === childId &&
              e.role === role &&
              e.kind === "biologica" &&
              e.parentId !== parentId,
          )
        : [];

    for (const rival of competingBio) {
      const descTarget = `Hipótesis rival biológica para ${childId} (${role}): compite con ${rival.parentId} (${rival.id}).`;
      if (!target.conflicts.some((c) => !c.resolved && c.description === descTarget)) {
        target.conflicts.push({
          id: `C-${target.conflicts.length + 1}`,
          description: descTarget,
          resolved: false,
          createdAt: now,
        });
      }
    }

    target.updatedAt = now;
    const computed = computeEdgeGrade(target, archive.sources, archive.persons, vault);
    target.grade = computed.grade;
    target.gradeReasons = computed.reasons;

    if (dryRun) {
      const clone = structuredClone(archive);
      clone.edges[target.id] = target;
      return {
        edge: target,
        updated: Boolean(existing),
        before,
        after: computeArchiveStats(clone),
        revision: archive.config.revision,
      };
    }

    for (const rival of competingBio) {
      const descRival = `Hipótesis rival biológica para ${childId} (${role}): compite con ${parentId} (${target.id}).`;
      if (!rival.conflicts.some((c) => !c.resolved && c.description === descRival)) {
        rival.conflicts.push({
          id: `C-${rival.conflicts.length + 1}`,
          description: descRival,
          resolved: false,
          createdAt: now,
        });
      }
      rival.updatedAt = now;
    }

    archive.edges[target.id] = target;
    saveArchive(
      dir,
      archive,
      "edge.add",
      `raices edge add ${target.id}`,
      { edgeId: target.id, childId, parentId, sourceId, grade: target.grade },
      vault,
    );
    return {
      edge: target,
      updated: Boolean(existing),
      before,
      after: computeArchiveStats(archive),
      revision: archive.config.revision,
    };
  });

  const safeDir = sanitizeNextStepArg(dir);
  const nextSteps: NextStep[] = [
    {
      cmd: `raices tree audit --dir ${safeDir}`,
      why: "Recalcular eslabón más débil y huecos prioritarios",
    },
  ];
  if (outcome.edge.grade === "G3") {
    nextSteps.unshift({
      cmd: `raices verify blind --dir ${safeDir} --source ${sanitizeNextStepArg(sourceId)} --out /tmp/raices-blind`,
      why: "Preparar lectura ciega cross-family para avanzar hacia G4",
    });
  }

  emitSuccess(
    { edge: outcome.edge, updated: outcome.updated, stats: outcome.after, dryRun },
    { revision: outcome.revision, dryRun },
    nextSteps,
    outOpts,
    () => {
      const action = outcome.updated ? "actualizada" : "+1 arista";
      if (dryRun) {
        return `${warn("[dry-run]")} Arista ${bold(outcome.edge.id)} resultaría en [${styleGrade(outcome.edge.grade)}].`;
      }
      const lines = [
        formatDeltaLine(
          `${action} ${outcome.edge.id} [${outcome.edge.grade}] ${childId} <- ${parentId}`,
          outcome.before,
          outcome.after,
        ),
      ];
      for (const r of outcome.edge.gradeReasons.slice(0, 2)) {
        lines.push(`  ${muted(r)}`);
      }
      return lines.join("\n");
    },
  );
  return 0;
}

function handleResolve(args: ParsedArgs, outOpts: OutputOptions): number {
  validateRequestedFields(outOpts.fields, ["edge", "resolvedConflictId", "dryRun"]);
  const params = mergeParams<{
    edge?: string;
    conflict?: string;
    resolution?: string;
  }>(args, ["edge", "conflict", "resolution"]);

  const edgeId = requireString(params.edge, "edge", "--edge E-001");
  const conflictId = requireString(params.conflict, "conflict", "--conflict C-1");
  const resolution = stripUnsafeControlChars(
    requireString(params.resolution, "resolution", '--resolution "Confirmado con acta original"'),
  );
  const dryRun = Boolean(args.dryRun);
  const dir = resolveWorkspaceDir(asString(args.dir));

  const outcome = withWorkspaceLock(dir, () => {
    const archive = loadArchive(dir);
    const vault = archive.config.privateLivingMode ? loadLivingVault(dir) : undefined;
    const edge = archive.edges[edgeId];
    if (!edge) {
      throw new AppError("EDGE_NOT_FOUND", {
        name: "EdgeNotFoundError",
        human: `No existe la arista ${edgeId}.`,
        hint: "Lista aristas con `raices edge list`.",
        exitCode: 2,
      });
    }
    const updated = structuredClone(edge);
    const targetConflict = updated.conflicts.find((c) => c.id === conflictId);
    if (!targetConflict) {
      throw new AppError("CONFLICT_NOT_FOUND", {
        name: "ConflictNotFoundError",
        human: `No existe el conflicto ${conflictId} en la arista ${edgeId}.`,
        hint: `Conflictos disponibles: ${updated.conflicts.map((c) => c.id).join(", ") || "ninguno"}.`,
        exitCode: 2,
      });
    }
    targetConflict.resolved = true;
    targetConflict.resolution = resolution;
    updated.updatedAt = new Date().toISOString();

    const computed = computeEdgeGrade(updated, archive.sources, archive.persons, vault);
    updated.grade = computed.grade;
    updated.gradeReasons = computed.reasons;

    if (!dryRun) {
      archive.edges[edgeId] = updated;
      saveArchive(
        dir,
        archive,
        "edge.resolve",
        `raices edge resolve ${edgeId} ${conflictId}`,
        { edgeId, conflictId, resolution, grade: updated.grade },
        vault,
      );
    }
    return { edge: updated, revision: archive.config.revision };
  });

  const safeDir = sanitizeNextStepArg(dir);
  emitSuccess(
    { edge: outcome.edge, resolvedConflictId: conflictId, dryRun },
    { revision: outcome.revision, dryRun },
    [
      {
        cmd: `raices tree audit --dir ${safeDir}`,
        why: "Revalidar la cadena tras resolver el conflicto",
      },
    ],
    outOpts,
    () =>
      dryRun
        ? `${warn("[dry-run]")} Conflicto ${conflictId} quedaría resuelto; arista ${bold(edgeId)} -> [${styleGrade(outcome.edge.grade)}].`
        : `${ok("✓")} Conflicto ${bold(conflictId)} resuelto en ${bold(edgeId)} -> [${styleGrade(outcome.edge.grade)}]`,
  );
  return 0;
}

function handleList(args: ParsedArgs, outOpts: OutputOptions): number {
  const params = mergeParams<{ child?: string; parent?: string; maxGrade?: string }>(args, [
    "child",
    "parent",
    "maxGrade",
  ]);
  const childFilter = asString(params.child);
  const parentFilter = asString(params.parent);
  const maxGradeRaw = asString(params.maxGrade)?.toUpperCase() as Grade | undefined;
  if (maxGradeRaw && !VALID_GRADES.has(maxGradeRaw)) {
    throw new AppError("INVALID_GRADE_FILTER", {
      name: "InvalidGradeFilterError",
      human: `Grado de filtro inválido: ${maxGradeRaw}.`,
      hint: "Usa G0, G1, G2, G3 o G4.",
      exitCode: 2,
    });
  }

  const dir = resolveWorkspaceDir(asString(args.dir));
  const archive = loadArchive(dir);

  const items = Object.values(archive.edges)
    .sort((a, b) => a.id.localeCompare(b.id))
    .filter((e) => {
      if (childFilter && e.childId !== childFilter) return false;
      if (parentFilter && e.parentId !== parentFilter) return false;
      if (maxGradeRaw && compareGrades(e.grade, maxGradeRaw) > 0) return false;
      return true;
    })
    .map((e) => ({
      id: e.id,
      childId: e.childId,
      childName: archive.persons[e.childId]
        ? formatPersonName(archive.persons[e.childId] as Person)
        : e.childId,
      parentId: e.parentId,
      parentName: archive.persons[e.parentId]
        ? formatPersonName(archive.persons[e.parentId] as Person)
        : e.parentId,
      role: e.role,
      kind: e.kind,
      grade: e.grade,
      sourcesCount: e.evidence.length,
      openConflicts: e.conflicts.filter((c) => !c.resolved).length,
    }));

  const safeDir = sanitizeNextStepArg(dir);
  const nextSteps: NextStep[] = [
    { cmd: `raices tree audit --dir ${safeDir}`, why: "Ordenar eslabones débiles por impacto" },
  ];

  emitSuccess(
    { total: items.length, items },
    { revision: archive.config.revision },
    nextSteps,
    outOpts,
    () => {
      if (items.length === 0) return `${ok("✓")} 0 aristas encontradas.`;
      const rows = items.map((e) => [
        bold(e.id),
        styleGrade(e.grade),
        `${e.childId} (${e.childName})`,
        `${e.parentId} (${e.parentName})`,
        e.role,
        String(e.sourcesCount),
      ]);
      return renderAlignedTable(["ID", "Grado", "Hijo/a", "Progenitor", "Rol", "Fuentes"], rows, {
        rightAlign: [5],
      });
    },
  );
  return 0;
}
