import { checkEdgeChronology, compareGrades } from "./grade.js";
import { detectPii } from "./sanitize.js";
import { formatPersonName } from "./store.js";
import type { Archive, Edge, Grade, LivingVault } from "./types.js";

export type WeakLinkFinding = {
  edgeId: string;
  generationFrom: number;
  generationTo: number;
  childId: string;
  childName: string;
  parentId: string;
  parentName: string;
  role: "father" | "mother";
  grade: Grade;
  ancestorsBehind: number;
  openConflicts: number;
  reasons: string[];
};

export type MissingParentGap = {
  personId: string;
  personName: string;
  generation: number;
  missingRoles: ("father" | "mother")[];
  placeHint?: string;
  yearHint?: number;
};

export type PiiWarning = {
  entityType: "person" | "source";
  entityId: string;
  kind: string;
  sample: string;
};

export type AuditReport = {
  rootPersonId?: string;
  ancestorsCount: number;
  edgesAudited: number;
  byGrade: Record<Grade, number>;
  cycles: string[];
  chronologyErrors: string[];
  chronologyWarnings: string[];
  weakLinks: WeakLinkFinding[];
  weakestLink?: WeakLinkFinding;
  missingParents: MissingParentGap[];
  piiWarnings: PiiWarning[];
  passed: boolean;
};

export function wouldCreateCycle(archive: Archive, childId: string, parentId: string): boolean {
  if (childId === parentId) return true;
  const up = new Map<string, string[]>();
  for (const e of Object.values(archive.edges)) {
    const list = up.get(e.childId) ?? [];
    list.push(e.parentId);
    up.set(e.childId, list);
  }
  const visited = new Set<string>();
  const stack = [parentId];
  while (stack.length > 0) {
    const cur = stack.pop();
    if (!cur || visited.has(cur)) continue;
    if (cur === childId) return true;
    visited.add(cur);
    for (const next of up.get(cur) ?? []) stack.push(next);
  }
  return false;
}

export function auditArchive(
  archive: Archive,
  explicitRootId?: string,
  vault?: LivingVault,
): AuditReport {
  const persons = archive.persons;
  const edges = Object.values(archive.edges);
  const upEdges = new Map<string, Edge[]>();
  for (const e of edges) {
    const list = upEdges.get(e.childId) ?? [];
    list.push(e);
    upEdges.set(e.childId, list);
  }

  const cycles: string[] = [];
  const state = new Map<string, 1 | 2>();
  const dfs = (id: string, path: string[]): void => {
    state.set(id, 1);
    for (const e of upEdges.get(id) ?? []) {
      const next = e.parentId;
      if (state.get(next) === 1) {
        cycles.push(`Ciclo detectado: ${[...path, next].join(" -> ")}`);
      } else if (!state.has(next) && persons[next]) {
        dfs(next, [...path, next]);
      }
    }
    state.set(id, 2);
  };
  for (const id of Object.keys(persons)) {
    if (!state.has(id)) dfs(id, [id]);
  }

  const chronologyErrors: string[] = [];
  const chronologyWarnings: string[] = [];
  for (const p of Object.values(persons)) {
    const b = p.birth?.year;
    const d = p.death?.year;
    if (b !== undefined && d !== undefined) {
      const slack = p.birth?.approximate || p.death?.approximate ? 3 : 0;
      if (d < b - slack) {
        chronologyErrors.push(
          `${p.id} (${formatPersonName(p, vault)}) murió en ${d} antes de nacer en ${b}.`,
        );
      } else if (d - b > 110) {
        chronologyErrors.push(
          `${p.id} (${formatPersonName(p, vault)}) vivió ${d - b} años (${b}-${d}).`,
        );
      } else if (d - b > 100) {
        chronologyWarnings.push(
          `Longevidad extrema: ${p.id} (${formatPersonName(p, vault)}) figura con ${d - b} años (${b}-${d}); verificar edad declarada en el acta original.`,
        );
      }
    }
  }

  for (const e of edges) {
    const c = checkEdgeChronology(persons[e.childId], persons[e.parentId], e.role, vault);
    chronologyErrors.push(...c.impossible);
    chronologyWarnings.push(...c.warnings);
  }

  const rootId = explicitRootId ?? archive.config.rootPersonId ?? Object.keys(persons).sort()[0];

  const genMap = new Map<string, number>();
  const walkedEdges: { gen: number; edge: Edge }[] = [];

  if (rootId && persons[rootId]) {
    genMap.set(rootId, 1);
    const queue = [rootId];
    const seenEdge = new Set<string>();
    while (queue.length > 0) {
      const cur = queue.shift();
      if (!cur) break;
      const g = genMap.get(cur) ?? 1;
      for (const e of upEdges.get(cur) ?? []) {
        if (!persons[e.parentId] || seenEdge.has(e.id)) continue;
        seenEdge.add(e.id);
        walkedEdges.push({ gen: g, edge: e });
        if (!genMap.has(e.parentId)) {
          genMap.set(e.parentId, g + 1);
          queue.push(e.parentId);
        }
      }
    }
  }

  const countBehind = (startId: string): number => {
    const seen = new Set<string>();
    const stack = [startId];
    while (stack.length > 0) {
      const cur = stack.pop();
      if (!cur || seen.has(cur)) continue;
      seen.add(cur);
      for (const e of upEdges.get(cur) ?? []) {
        if (persons[e.parentId]) stack.push(e.parentId);
      }
    }
    return seen.size;
  };

  const byGrade: Record<Grade, number> = { G0: 0, G1: 0, G2: 0, G3: 0, G4: 0 };
  const targetEdges =
    walkedEdges.length > 0 ? walkedEdges : edges.map((edge) => ({ gen: 1, edge }));
  const weakLinks: WeakLinkFinding[] = [];

  for (const { gen, edge } of targetEdges) {
    byGrade[edge.grade] += 1;
    const openConflicts = edge.conflicts.filter((c) => !c.resolved).length;
    if (compareGrades(edge.grade, "G3") < 0 || openConflicts > 0) {
      const child = persons[edge.childId];
      const parent = persons[edge.parentId];
      weakLinks.push({
        edgeId: edge.id,
        generationFrom: gen,
        generationTo: gen + 1,
        childId: edge.childId,
        childName: child ? formatPersonName(child, vault) : edge.childId,
        parentId: edge.parentId,
        parentName: parent ? formatPersonName(parent, vault) : edge.parentId,
        role: edge.role,
        grade: edge.grade,
        ancestorsBehind: countBehind(edge.parentId),
        openConflicts,
        reasons: edge.gradeReasons,
      });
    }
  }

  weakLinks.sort(
    (a, b) =>
      compareGrades(a.grade, b.grade) ||
      a.generationFrom - b.generationFrom ||
      b.ancestorsBehind - a.ancestorsBehind,
  );

  const missingParents: MissingParentGap[] = [];
  for (const [pid, gen] of [...genMap.entries()].sort((a, b) => a[1] - b[1])) {
    const p = persons[pid];
    if (!p) continue;
    const roles = new Set((upEdges.get(pid) ?? []).map((e) => e.role));
    const missing: ("father" | "mother")[] = [];
    if (!roles.has("father")) missing.push("father");
    if (!roles.has("mother")) missing.push("mother");
    if (missing.length > 0) {
      missingParents.push({
        personId: pid,
        personName: formatPersonName(p, vault),
        generation: gen,
        missingRoles: missing,
        placeHint: p.birth?.place ?? p.death?.place,
        yearHint: p.birth?.year ?? p.death?.year,
      });
    }
  }

  const piiWarnings: PiiWarning[] = [];
  for (const p of Object.values(persons)) {
    for (const note of p.notes) {
      for (const hit of detectPii(note.text)) {
        piiWarnings.push({
          entityType: "person",
          entityId: p.id,
          kind: hit.kind,
          sample: hit.sample,
        });
      }
    }
  }
  for (const s of Object.values(archive.sources)) {
    const fields = [s.title, s.quote?.text ?? ""].join(" ");
    for (const hit of detectPii(fields)) {
      piiWarnings.push({
        entityType: "source",
        entityId: s.id,
        kind: hit.kind,
        sample: hit.sample,
      });
    }
  }

  const passed = cycles.length === 0 && chronologyErrors.length === 0;
  return {
    rootPersonId: rootId,
    ancestorsCount: Math.max(0, genMap.size - 1),
    edgesAudited: targetEdges.length,
    byGrade,
    cycles,
    chronologyErrors,
    chronologyWarnings,
    weakLinks,
    weakestLink: weakLinks[0],
    missingParents: missingParents.slice(0, 12),
    piiWarnings,
    passed,
  };
}
