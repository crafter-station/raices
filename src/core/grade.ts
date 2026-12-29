import type { Edge, Grade, LivingVault, Person, Source, SourceKind } from "./types.js";

const GRADE_ORDER: Record<Grade, number> = {
  G0: 0,
  G1: 1,
  G2: 2,
  G3: 3,
  G4: 4,
};

export function compareGrades(a: Grade, b: Grade): number {
  return GRADE_ORDER[a] - GRADE_ORDER[b];
}

export function extractModelFamily(modelId: string): string {
  const normalized = modelId.trim().toLowerCase();
  const modelPart = normalized.split("/").at(-1) ?? normalized;

  if (/(claude|opus|sonnet|haiku|fable)/.test(modelPart)) return "anthropic";
  if (/(^gpt|gpt-|o1\b|o3\b|o4\b|astra|codex|\bsol\b|\bluna\b)/.test(modelPart)) return "openai";
  if (/(gemini|neon|hydrogen|argon|carbon|helium)/.test(modelPart)) return "google";
  if (/deepseek/.test(modelPart)) return "deepseek";
  if (/(llama|meta)/.test(modelPart)) return "meta";
  if (/mistral|mixtral/.test(modelPart)) return "mistral";
  if (/qwen/.test(modelPart)) return "qwen";
  if (/grok/.test(modelPart)) return "xai";

  const segments = normalized.split("/").filter(Boolean);
  for (const seg of segments) {
    if (
      ["anthropic", "openai", "google", "deepseek", "meta", "mistral", "xai", "qwen"].includes(seg)
    ) {
      return seg;
    }
  }
  return "unknown";
}

export function isSameModelFamily(modelA: string, modelB: string): boolean {
  const famA = extractModelFamily(modelA);
  const famB = extractModelFamily(modelB);
  if (famA === "unknown" || famB === "unknown") return true;
  return famA === famB;
}

function effectiveBirth(person: Person | undefined, vault?: LivingVault) {
  if (!person) return undefined;
  if (person.birth) return person.birth;
  if (person.livingVaultRef && vault?.entries[person.livingVaultRef]?.birth) {
    return vault.entries[person.livingVaultRef]?.birth;
  }
  return undefined;
}

export function checkEdgeChronology(
  child: Person | undefined,
  parent: Person | undefined,
  role: "father" | "mother",
  vault?: LivingVault,
): { impossible: string[]; warnings: string[] } {
  const impossible: string[] = [];
  const warnings: string[] = [];
  if (!child || !parent) return { impossible, warnings };

  const cBirthFact = effectiveBirth(child, vault);
  const pBirthFact = effectiveBirth(parent, vault);
  const cBirth = cBirthFact?.year;
  const pBirth = pBirthFact?.year;
  const pDeath = parent.death?.year;
  const slack = cBirthFact?.approximate || pBirthFact?.approximate ? 5 : 0;

  if (cBirth !== undefined && pBirth !== undefined) {
    const age = cBirth - pBirth;
    const maxAge = role === "mother" ? 55 : 90;
    const warnHighAge = role === "mother" ? 45 : 55;
    if (age < 12 - slack) {
      impossible.push(
        `Edad imposible: ${parent.id} tendría ${age} años al nacer ${child.id} (${pBirth} -> ${cBirth}).`,
      );
    } else if (age < 15) {
      warnings.push(
        `Tensión cronológica: ${parent.id} tendría ${age} años al nacer ${child.id} (${pBirth} -> ${cBirth}); requiere verificación antes de promover.`,
      );
    } else if (age > maxAge + slack) {
      impossible.push(
        `Edad fuera de rango biológico: ${parent.id} (${role}) tendría ${age} años al nacer ${child.id}.`,
      );
    } else if (age >= warnHighAge) {
      warnings.push(
        `Tensión cronológica: ${parent.id} (${role}) tendría ${age} años al nacer ${child.id} (${pBirth} -> ${cBirth}); revisar homónimo o edad declarada antes de promover.`,
      );
    }
  }

  if (cBirth !== undefined && pDeath !== undefined) {
    const deathSlack = cBirthFact?.approximate || parent.death?.approximate ? 3 : 0;
    const posthumousMargin = role === "father" ? 1 : 0;
    if (cBirth > pDeath + posthumousMargin + deathSlack) {
      impossible.push(
        `Nacimiento posterior a defunción: ${child.id} (${cBirth}) nació después de morir ${parent.id} (${pDeath}).`,
      );
    }
  }

  return { impossible, warnings };
}

export function normalizeActKey(act: string): string {
  return act
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 64);
}

export function deriveIndependenceGroup(kind: SourceKind, act: string, informant: string): string {
  const actKey = normalizeActKey(act);
  if (kind !== "oral") return actKey;
  const informantKey = normalizeActKey(informant);
  if (!informantKey) return actKey;
  return normalizeActKey(`${actKey.slice(0, 38)} ${informantKey}`);
}

export function isValidDirectImageSource(src: Source | undefined): boolean {
  if (src?.kind !== "imagen") return false;
  return Boolean(
    src.sha256 && /^[a-f0-9]{64}$/.test(src.sha256) && src.folio?.trim() && src.quote?.text.trim(),
  );
}

export function computeEdgeGrade(
  edge: Omit<Edge, "grade" | "gradeReasons">,
  sources: Record<string, Source>,
  persons: Record<string, Person>,
  vault?: LivingVault,
): { grade: Grade; reasons: string[] } {
  const reasons: string[] = [];
  const child = persons[edge.childId];
  const parent = persons[edge.parentId];
  const chrono = checkEdgeChronology(child, parent, edge.role, vault);

  const openConflicts = edge.conflicts.filter((c) => !c.resolved);
  const rivalControls = edge.controls.filter((c) => c.status === "rival_encontrado");
  const allConflictsCount =
    openConflicts.length + rivalControls.length + chrono.impossible.length + chrono.warnings.length;

  const validGroups = new Set<string>();
  const shaToGroup = new Map<string, string>();
  const directImageSourceIds = new Set<string>();
  let hasOral = false;
  let hasIndexOrGazette = false;
  let hasReadImageDirect = false;

  for (const ev of edge.evidence) {
    const src = sources[ev.sourceId];
    if (!src) continue;
    if (ev.statesParentage === "no") continue;
    if (src.kind === "arbol") {
      reasons.push(`Fuente ${src.id} es árbol colaborativo (aporta 0 grupos independientes).`);
      continue;
    }

    const canonicalGroup =
      (src.sha256 && shaToGroup.get(src.sha256)) ??
      (src.independenceGroup || deriveIndependenceGroup(src.kind, src.act, src.informant));
    if (src.sha256 && !shaToGroup.has(src.sha256)) {
      shaToGroup.set(src.sha256, canonicalGroup);
    }
    validGroups.add(canonicalGroup);

    if (src.kind === "oral") {
      hasOral = true;
      if (ev.statesParentage === "indirecta") {
        reasons.push(
          `Fuente oral ${src.id} declara filiación de forma indirecta (requiere confirmación directa o partida).`,
        );
      }
    } else if (src.kind === "indice" || src.kind === "aviso_oficial") {
      if (ev.statesParentage === "directa") {
        hasIndexOrGazette = true;
      } else {
        hasOral = true;
        reasons.push(
          `Fuente ${src.id} (${src.kind}) solo infiere filiación indirecta (tope G1 hasta declarar filiación directa).`,
        );
      }
    } else if (src.kind === "imagen") {
      if (isValidDirectImageSource(src) && ev.statesParentage === "directa") {
        hasReadImageDirect = true;
        directImageSourceIds.add(src.id);
      } else {
        hasIndexOrGazette = true;
        reasons.push(
          `Imagen ${src.id} incompleta o filiación indirecta (falta sha256/folio/cita o declaración directa).`,
        );
      }
    }
  }

  const hasValidBlind = edge.blindChecks.some((b) => {
    if (b.verdict !== "agrees") return false;
    if (!directImageSourceIds.has(b.sourceId)) return false;
    const src = sources[b.sourceId];
    if (!src || !isValidDirectImageSource(src)) return false;
    if (b.sha256 && src.sha256 && b.sha256 !== src.sha256) return false;
    return !isSameModelFamily(b.authorModel, b.readerModel);
  });
  const hasBlindDisagreement = edge.blindChecks.some(
    (b) => b.verdict === "disagrees" && directImageSourceIds.has(b.sourceId),
  );
  const hasPassingControl =
    edge.controls.some((c) => c.status === "ok") && rivalControls.length === 0;

  if (chrono.impossible.length > 0) {
    reasons.push(...chrono.impossible);
    return { grade: "G0", reasons };
  }

  let grade: Grade;
  if (hasReadImageDirect) {
    grade = "G3";
  } else if (hasIndexOrGazette) {
    grade = "G2";
  } else if (hasOral) {
    grade = "G1";
  } else {
    reasons.push("Sin evidencia primaria, índice ni testimonio oral que declare filiación.");
    return { grade: "G0", reasons };
  }

  if (chrono.warnings.length > 0) reasons.push(...chrono.warnings);
  if (openConflicts.length > 0) {
    reasons.push(`${openConflicts.length} conflicto(s) abierto(s) bloquean promoción a G4.`);
  }
  if (rivalControls.length > 0) {
    reasons.push("Control detectó candidato rival (bloquea G4 hasta resolverse).");
  }
  if (hasBlindDisagreement) {
    reasons.push("Desacuerdo en lectura ciega requiere revisión humana.");
  }

  if (
    grade === "G3" &&
    validGroups.size >= 2 &&
    hasValidBlind &&
    hasPassingControl &&
    allConflictsCount === 0 &&
    !hasBlindDisagreement
  ) {
    grade = "G4";
    reasons.push(
      `Promovido a G4: imagen leída + ${validGroups.size} grupos independientes + lectura ciega cross-family + control ok + 0 conflictos.`,
    );
  } else if (grade === "G3") {
    const missing: string[] = [];
    if (validGroups.size < 2) missing.push("2do grupo independiente");
    if (!hasValidBlind) missing.push("lectura ciega cross-family sobre la imagen");
    if (!hasPassingControl) missing.push("control negativo ok sin rivales");
    if (allConflictsCount > 0 || hasBlindDisagreement) missing.push("resolver conflictos");
    if (missing.length > 0) {
      reasons.push(`En G3; para G4 falta: ${missing.join(", ")}.`);
    }
  }

  return { grade, reasons };
}
