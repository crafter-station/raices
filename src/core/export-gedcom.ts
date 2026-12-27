import { AppError } from "../cli/foundation/error-map.js";
import { auditArchive } from "./dag-checker.js";
import { buildLivingNamePatterns, redactLivingText, redactPii } from "./sanitize.js";
import { formatPersonName } from "./store.js";
import type { Archive, LivingVault, Person } from "./types.js";
import { CLI_VERSION } from "./version.js";

const GEDCOM_MONTHS = [
  "JAN",
  "FEB",
  "MAR",
  "APR",
  "MAY",
  "JUN",
  "JUL",
  "AUG",
  "SEP",
  "OCT",
  "NOV",
  "DEC",
];

function gedcomDateToday(): string {
  const d = new Date();
  return `${d.getUTCDate()} ${GEDCOM_MONTHS[d.getUTCMonth()] ?? "JAN"} ${d.getUTCFullYear()}`;
}

function sanitizeGedcomText(text: string, livingPatterns: RegExp[]): string {
  const cleaned =
    livingPatterns.length > 0 ? redactLivingText(text, livingPatterns) : redactPii(text);
  return cleaned.replace(/[\r\n]+/g, " ").trim();
}

function gedcomName(
  p: Person,
  includeLiving: boolean,
  livingPatterns: RegExp[],
  vault?: LivingVault,
): string {
  if (p.living && !includeLiving) return "Familiar /Vivo/";
  const full = sanitizeGedcomText(formatPersonName(p, vault), livingPatterns);
  if (p.livingVaultRef && vault?.entries[p.livingVaultRef]) {
    const v = vault.entries[p.livingVaultRef];
    if (v) {
      const given = sanitizeGedcomText(v.givenName, livingPatterns);
      const vs = sanitizeGedcomText(
        [v.paterno, v.materno].filter(Boolean).join(" "),
        livingPatterns,
      );
      return vs ? `${given} /${vs}/` : full;
    }
  }
  const given = sanitizeGedcomText(p.givenName, livingPatterns);
  const surnames = sanitizeGedcomText(
    [p.paterno, p.materno].filter(Boolean).join(" "),
    livingPatterns,
  );
  return surnames ? `${given} /${surnames}/` : full;
}

export function exportGedcom7(
  archive: Archive,
  opts: { includeLiving: boolean; rootId?: string; vault?: LivingVault },
): string {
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

  const lines: string[] = [];
  const report = auditArchive(archive, opts.rootId);
  const livingPatterns = opts.includeLiving ? [] : buildLivingNamePatterns(livingNames);

  const opaqueGroupMap = new Map<string, string>();
  const getOpaqueGroup = (group: string): string => {
    if (opts.includeLiving) return group;
    const existing = opaqueGroupMap.get(group);
    if (existing) return existing;
    const id = `IG-${String(opaqueGroupMap.size + 1).padStart(2, "0")}`;
    opaqueGroupMap.set(group, id);
    return id;
  };

  lines.push("0 HEAD");
  lines.push("1 GEDC");
  lines.push("2 VERS 7.0");
  lines.push("1 SOUR RAICES");
  lines.push("2 NAME raices CLI");
  lines.push(`2 VERS ${CLI_VERSION}`);
  lines.push(`1 DATE ${gedcomDateToday()}`);
  lines.push("1 LANG es");
  lines.push(
    `1 NOTE Archivo ${sanitizeGedcomText(archive.config.title, livingPatterns)}. Vivos ${opts.includeLiving ? "INCLUIDOS con consentimiento" : "REDACTADOS"}. ${report.weakestLink ? `Eslabon mas debil: ${report.weakestLink.edgeId} (${report.weakestLink.grade}).` : "Sin eslabones debiles."}`,
  );

  const indiXref = new Map<string, string>();
  const personList = Object.values(archive.persons).sort((a, b) => a.id.localeCompare(b.id));
  for (const [idx, p] of personList.entries()) {
    indiXref.set(p.id, `@I${idx + 1}@`);
  }

  const sourXref = new Map<string, string>();
  const sourceList = Object.values(archive.sources).sort((a, b) => a.id.localeCompare(b.id));
  for (const [idx, s] of sourceList.entries()) {
    sourXref.set(s.id, `@S${idx + 1}@`);
  }

  type FamBucket = {
    xref: string;
    fatherId?: string;
    motherId?: string;
    pedi: string;
    children: string[];
    sourceIds: Set<string>;
    notes: string[];
  };
  const fams = new Map<string, FamBucket>();
  let famCounter = 1;
  const childToFams = new Map<string, { famXref: string; pedi: string }[]>();
  const parentToFams = new Map<string, Set<string>>();

  const edgesByChild = new Map<string, (typeof archive.edges)[string][]>();
  for (const edge of Object.values(archive.edges)) {
    const list = edgesByChild.get(edge.childId) ?? [];
    list.push(edge);
    edgesByChild.set(edge.childId, list);
  }

  for (const [childId, cEdges] of [...edgesByChild.entries()].sort((a, b) =>
    a[0].localeCompare(b[0]),
  )) {
    const fathers = cEdges.filter((e) => e.role === "father");
    const mothers = cEdges.filter((e) => e.role === "mother");

    const pairs: { father?: (typeof cEdges)[number]; mother?: (typeof cEdges)[number] }[] = [];
    if (
      fathers.length <= 1 &&
      mothers.length <= 1 &&
      fathers[0]?.kind === (mothers[0]?.kind ?? fathers[0]?.kind)
    ) {
      pairs.push({ father: fathers[0], mother: mothers[0] });
    } else {
      for (const f of fathers) pairs.push({ father: f });
      for (const m of mothers) pairs.push({ mother: m });
    }

    for (const pair of pairs) {
      const fId = pair.father?.parentId;
      const mId = pair.mother?.parentId;
      const kind = pair.father?.kind ?? pair.mother?.kind ?? "biologica";
      const pedi = kind === "adoptiva" ? "ADOPTED" : kind === "legal" ? "FOSTER" : "BIRTH";
      const key = `${fId ?? ""}|${mId ?? ""}|${pedi}`;
      let fam = fams.get(key);
      if (!fam) {
        fam = {
          xref: `@F${famCounter++}@`,
          fatherId: fId,
          motherId: mId,
          pedi,
          children: [],
          sourceIds: new Set<string>(),
          notes: [],
        };
        fams.set(key, fam);
      }
      if (!fam.children.includes(childId)) fam.children.push(childId);
      for (const e of [pair.father, pair.mother]) {
        if (!e) continue;
        for (const ev of e.evidence) fam.sourceIds.add(ev.sourceId);
        fam.notes.push(`${e.role}:${e.parentId} [${e.grade}, ${e.kind}]`);
      }

      const cList = childToFams.get(childId) ?? [];
      if (!cList.some((x) => x.famXref === fam.xref)) cList.push({ famXref: fam.xref, pedi });
      childToFams.set(childId, cList);

      if (fId) {
        const set = parentToFams.get(fId) ?? new Set();
        set.add(fam.xref);
        parentToFams.set(fId, set);
      }
      if (mId) {
        const set = parentToFams.get(mId) ?? new Set();
        set.add(fam.xref);
        parentToFams.set(mId, set);
      }
    }
  }

  for (const p of personList) {
    const xref = indiXref.get(p.id);
    if (!xref) continue;
    const hide = p.living && !opts.includeLiving;
    lines.push(`0 ${xref} INDI`);
    lines.push(`1 NAME ${gedcomName(p, opts.includeLiving, livingPatterns, opts.vault)}`);
    lines.push(`1 SEX ${p.sex}`);
    if (p.living) lines.push("1 RESN PRIVACY");
    const effectiveBirth =
      p.birth ?? (p.livingVaultRef ? opts.vault?.entries[p.livingVaultRef]?.birth : undefined);
    if (
      !hide &&
      effectiveBirth &&
      (effectiveBirth.year || effectiveBirth.dateText || effectiveBirth.place)
    ) {
      lines.push("1 BIRT");
      if (effectiveBirth.dateText || effectiveBirth.year) {
        const dt =
          effectiveBirth.dateText ??
          `${effectiveBirth.approximate ? "ABT " : ""}${effectiveBirth.year}`;
        lines.push(`2 DATE ${sanitizeGedcomText(dt, livingPatterns)}`);
      }
      if (effectiveBirth.place)
        lines.push(`2 PLAC ${sanitizeGedcomText(effectiveBirth.place, livingPatterns)}`);
    }
    if (!hide && p.death && (p.death.year || p.death.dateText || p.death.place)) {
      lines.push("1 DEAT");
      if (p.death.dateText || p.death.year) {
        const dt = p.death.dateText ?? `${p.death.approximate ? "ABT " : ""}${p.death.year}`;
        lines.push(`2 DATE ${sanitizeGedcomText(dt, livingPatterns)}`);
      }
      if (p.death.place) lines.push(`2 PLAC ${sanitizeGedcomText(p.death.place, livingPatterns)}`);
    }
    if (!hide && p.variants.length > 0) {
      lines.push(
        `1 NOTE Variantes de apellido: ${sanitizeGedcomText(p.variants.join(", "), livingPatterns)}`,
      );
    }
    for (const fc of childToFams.get(p.id) ?? []) {
      lines.push(`1 FAMC ${fc.famXref}`);
      if (fc.pedi !== "BIRTH") lines.push(`2 PEDI ${fc.pedi}`);
    }
    for (const famsRef of parentToFams.get(p.id) ?? []) {
      lines.push(`1 FAMS ${famsRef}`);
    }
  }

  for (const fam of fams.values()) {
    lines.push(`0 ${fam.xref} FAM`);
    if (fam.fatherId && indiXref.has(fam.fatherId)) {
      lines.push(`1 HUSB ${indiXref.get(fam.fatherId)}`);
    }
    if (fam.motherId && indiXref.has(fam.motherId)) {
      lines.push(`1 WIFE ${indiXref.get(fam.motherId)}`);
    }
    for (const cid of fam.children) {
      if (indiXref.has(cid)) lines.push(`1 CHIL ${indiXref.get(cid)}`);
    }
    for (const sid of fam.sourceIds) {
      if (sourXref.has(sid)) lines.push(`1 SOUR ${sourXref.get(sid)}`);
    }
    if (fam.notes.length > 0) {
      lines.push(
        `1 NOTE Grados de arista: ${sanitizeGedcomText(fam.notes.join("; "), livingPatterns)}`,
      );
    }
  }

  for (const s of sourceList) {
    const xref = sourXref.get(s.id);
    if (!xref) continue;
    lines.push(`0 ${xref} SOUR`);
    lines.push(`1 TITL ${sanitizeGedcomText(s.title, livingPatterns)}`);
    lines.push(`1 AUTH ${sanitizeGedcomText(s.informant, livingPatterns)}`);
    const detail = [
      `Tipo: ${s.kind}`,
      `Acto: ${s.act}`,
      `Grupo independencia: ${getOpaqueGroup(s.independenceGroup)}`,
      s.folio ? `Folio: ${s.folio}` : "",
      s.sha256 ? `SHA256: ${s.sha256.slice(0, 16)}` : "",
      s.quote ? `Cita: ${s.quote.text}` : "",
    ]
      .filter(Boolean)
      .join(" | ");
    lines.push(`1 NOTE ${sanitizeGedcomText(detail, livingPatterns)}`);
  }

  lines.push("0 TRLR");
  return `${lines.join("\n")}\n`;
}
