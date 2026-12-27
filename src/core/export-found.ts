import { AppError } from "../cli/foundation/error-map.js";
import { auditArchive } from "./dag-checker.js";
import { buildLivingNamePatterns, redactLivingText, redactPii } from "./sanitize.js";
import { formatPersonName } from "./store.js";
import type { Archive, Grade, LivingVault } from "./types.js";

const GRADE_TO_BARS: Record<Grade, number> = {
  G0: 1,
  G1: 2,
  G2: 3,
  G3: 4,
  G4: 5,
};

export type FoundBundle = {
  schemaVersion: "raices-found-v1";
  title: string;
  exportedAt: string;
  privacyMode: "public-strict" | "owner-local-living";
  weakestLink?: {
    edgeId: string;
    grade: Grade;
    childId: string;
    parentId: string;
    ancestorsBehind: number;
  };
  people: {
    id: string;
    displayName: string;
    sex: string;
    living: boolean;
    redacted: boolean;
    paterno?: string;
    materno?: string;
    variants?: string[];
    birthYear?: number;
    birthPlace?: string;
    deathYear?: number;
    deathPlace?: string;
    confidenceBars: number;
    strongestGrade: Grade | "ROOT";
  }[];
  edges: {
    id: string;
    childId: string;
    parentId: string;
    role: "father" | "mother";
    kind: string;
    grade: Grade;
    confidenceBars: number;
    sourceIds: string[];
    openConflicts: number;
  }[];
  sources: {
    id: string;
    title: string;
    kind: string;
    informant: string;
    act: string;
    independenceGroup: string;
    folio?: string;
    sha256?: string;
    date?: string;
    place?: string;
    quote?: string;
  }[];
  openQuestions: {
    personId: string;
    personName: string;
    generation: number;
    missingRoles: ("father" | "mother")[];
    placeHint?: string;
    yearHint?: number;
  }[];
};

export function exportFoundBundle(
  archive: Archive,
  opts: { includeLiving: boolean; rootId?: string; vault?: LivingVault },
): FoundBundle {
  const livingNames: string[] = [];
  for (const p of Object.values(archive.persons)) {
    if (!p.living) continue;
    if (p.livingVaultRef && !opts.vault?.entries[p.livingVaultRef]) {
      throw new AppError("VAULT_ENTRY_MISSING", {
        name: "VaultEntryMissingError",
        human: `Falta la entrada de bóveda para ${p.id}; no se puede garantizar la redacción de su nombre en las fuentes.`,
        hint: "Restaura vault/living.json antes de exportar.",
        exitCode: 2,
      });
    }
    livingNames.push(formatPersonName(p, opts.vault));
  }

  const report = auditArchive(archive, opts.rootId);
  const edges = Object.values(archive.edges);
  const livingPatterns = opts.includeLiving ? [] : buildLivingNamePatterns(livingNames);
  const cleanText = (text: string): string =>
    livingPatterns.length > 0 ? redactLivingText(text, livingPatterns) : redactPii(text);

  const opaqueGroupMap = new Map<string, string>();
  const getOpaqueGroup = (group: string): string => {
    if (opts.includeLiving) return group;
    const existing = opaqueGroupMap.get(group);
    if (existing) return existing;
    const id = `IG-${String(opaqueGroupMap.size + 1).padStart(2, "0")}`;
    opaqueGroupMap.set(group, id);
    return id;
  };

  const parentEdgesByPerson = new Map<string, Grade[]>();
  for (const e of edges) {
    const list = parentEdgesByPerson.get(e.parentId) ?? [];
    list.push(e.grade);
    parentEdgesByPerson.set(e.parentId, list);
  }

  const people = Object.values(archive.persons)
    .sort((a, b) => a.id.localeCompare(b.id))
    .map((p) => {
      const hide = p.living && !opts.includeLiving;
      const grades = parentEdgesByPerson.get(p.id) ?? [];
      const best = grades.sort().at(-1);
      const isRoot = p.id === (opts.rootId ?? archive.config.rootPersonId);
      const strongestGrade: Grade | "ROOT" = best ?? (isRoot ? "ROOT" : "G0");
      const confidenceBars = strongestGrade === "ROOT" ? 5 : GRADE_TO_BARS[strongestGrade];

      if (hide) {
        return {
          id: p.id,
          displayName: "Familiar vivo",
          sex: p.sex,
          living: true,
          redacted: true,
          confidenceBars,
          strongestGrade,
        };
      }

      const effectiveBirth =
        p.birth ?? (p.livingVaultRef ? opts.vault?.entries[p.livingVaultRef]?.birth : undefined);
      const effectiveVariants =
        p.variants.length > 0
          ? p.variants
          : ((p.livingVaultRef ? opts.vault?.entries[p.livingVaultRef]?.variants : undefined) ??
            []);

      return {
        id: p.id,
        displayName: cleanText(formatPersonName(p, opts.vault)),
        sex: p.sex,
        living: p.living,
        redacted: false,
        paterno: p.paterno || undefined,
        materno: p.materno || undefined,
        variants: effectiveVariants.length > 0 ? effectiveVariants : undefined,
        birthYear: effectiveBirth?.year,
        birthPlace: effectiveBirth?.place ? cleanText(effectiveBirth.place) : undefined,
        deathYear: p.death?.year,
        deathPlace: p.death?.place ? cleanText(p.death.place) : undefined,
        confidenceBars,
        strongestGrade,
      };
    });

  const redactedIds = new Set(people.filter((p) => p.redacted).map((p) => p.id));

  return {
    schemaVersion: "raices-found-v1",
    title: cleanText(archive.config.title),
    exportedAt: new Date().toISOString(),
    privacyMode: opts.includeLiving ? "owner-local-living" : "public-strict",
    weakestLink: report.weakestLink
      ? {
          edgeId: report.weakestLink.edgeId,
          grade: report.weakestLink.grade,
          childId: report.weakestLink.childId,
          parentId: report.weakestLink.parentId,
          ancestorsBehind: report.weakestLink.ancestorsBehind,
        }
      : undefined,
    people,
    edges: edges
      .sort((a, b) => a.id.localeCompare(b.id))
      .map((e) => ({
        id: e.id,
        childId: e.childId,
        parentId: e.parentId,
        role: e.role,
        kind: e.kind,
        grade: e.grade,
        confidenceBars: GRADE_TO_BARS[e.grade],
        sourceIds: e.evidence.map((ev) => ev.sourceId),
        openConflicts: e.conflicts.filter((c) => !c.resolved).length,
      })),
    sources: Object.values(archive.sources)
      .sort((a, b) => a.id.localeCompare(b.id))
      .map((s) => ({
        id: s.id,
        title: cleanText(s.title),
        kind: s.kind,
        informant: cleanText(s.informant),
        act: cleanText(s.act),
        independenceGroup: getOpaqueGroup(s.independenceGroup),
        folio: s.folio,
        sha256: s.sha256,
        date: s.date,
        place: s.place ? cleanText(s.place) : undefined,
        quote: s.quote ? cleanText(s.quote.text) : undefined,
      })),
    openQuestions: report.missingParents.map((g) => {
      const isRedacted = redactedIds.has(g.personId);
      return {
        personId: g.personId,
        personName: isRedacted ? "Familiar vivo" : cleanText(g.personName),
        generation: g.generation,
        missingRoles: g.missingRoles,
        placeHint: isRedacted ? undefined : g.placeHint ? cleanText(g.placeHint) : undefined,
        yearHint: isRedacted ? undefined : g.yearHint,
      };
    }),
  };
}
