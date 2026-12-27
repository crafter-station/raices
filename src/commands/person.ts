import type { ParsedArgs } from "../cli/foundation/argv.js";
import { AppError } from "../cli/foundation/error-map.js";
import { bold, dim, muted, ok, warn } from "../cli/platform/style.js";
import { emitSuccess, type OutputOptions } from "../core/envelope.js";
import { sanitizeNextStepArg, stripUnsafeControlChars, wrapUntrusted } from "../core/sanitize.js";
import {
  computeArchiveStats,
  formatPersonName,
  inferLiving,
  loadArchive,
  loadLivingVault,
  nextSequentialId,
  resolveWorkspaceDir,
  saveArchive,
  saveLivingVaultEntry,
  withWorkspaceLock,
} from "../core/store.js";
import type { EventFact, NextStep, Person, Sex } from "../core/types.js";
import {
  asBoolean,
  asNumber,
  asString,
  asStringArray,
  formatDeltaLine,
  mergeParams,
  renderAlignedTable,
  requireString,
  styleGrade,
  validateRequestedFields,
} from "./helpers.js";

export function runPerson(verb: string, args: ParsedArgs, outOpts: OutputOptions): number {
  switch (verb) {
    case "add":
      return handleAdd(args, outOpts);
    case "get":
      return handleGet(args, outOpts);
    case "list":
      return handleList(args, outOpts);
    default:
      throw new AppError("UNKNOWN_VERB", {
        name: "UnknownVerbError",
        human: `Subcomando desconocido para \`person\`: ${verb || "(vacío)"}.`,
        hint: "Usa `raices person add|get|list`.",
        exitCode: 2,
      });
  }
}

function handleAdd(args: ParsedArgs, outOpts: OutputOptions): number {
  validateRequestedFields(outOpts.fields, ["person", "stats", "vaultStored", "dryRun"]);
  const params = mergeParams<{
    given?: string;
    paterno?: string;
    materno?: string;
    variant?: string | string[];
    sex?: string;
    birthYear?: number;
    birthApprox?: boolean;
    birthPlace?: string;
    parish?: string;
    jurisdictionParent?: string;
    deathYear?: number;
    deathPlace?: string;
    living?: boolean;
    root?: boolean;
    note?: string;
  }>(args, [
    "given",
    "paterno",
    "materno",
    "variant",
    "sex",
    "birthYear",
    "birthApprox",
    "birthPlace",
    "parish",
    "jurisdictionParent",
    "deathYear",
    "deathPlace",
    "living",
    "root",
    "note",
  ]);

  const given = stripUnsafeControlChars(
    requireString(params.given, "given", '--given "Maria" --paterno "Mendoza" --materno "Paredes"'),
  );
  const paterno = stripUnsafeControlChars(asString(params.paterno) ?? "");
  const materno = stripUnsafeControlChars(asString(params.materno) ?? "");
  const variants = asStringArray(params.variant).map(stripUnsafeControlChars).filter(Boolean);
  const sexRaw = (asString(params.sex) ?? "U").toUpperCase();
  if (sexRaw !== "M" && sexRaw !== "F" && sexRaw !== "U") {
    throw new AppError("INVALID_SEX", {
      name: "InvalidSexError",
      human: `Sexo inválido: ${sexRaw}.`,
      hint: "Usa `--sex M`, `--sex F` o `--sex U`.",
      exitCode: 2,
    });
  }
  const birthYear = asNumber(params.birthYear, "birth-year");
  const deathYear = asNumber(params.deathYear, "death-year");
  if (birthYear !== undefined && deathYear !== undefined && deathYear < birthYear) {
    throw new AppError("IMPOSSIBLE_DATES", {
      name: "ImpossibleDatesError",
      human: `Año de defunción (${deathYear}) anterior al de nacimiento (${birthYear}).`,
      hint: "Revisa --birth-year y --death-year antes de guardar.",
      exitCode: 2,
    });
  }
  const explicitLiving = asBoolean(params.living);
  const living = inferLiving(birthYear, deathYear, explicitLiving);
  const setAsRoot = asBoolean(params.root) ?? false;
  const dryRun = Boolean(args.dryRun);

  const birth: EventFact | undefined =
    birthYear !== undefined || params.birthPlace || params.parish || params.jurisdictionParent
      ? {
          year: birthYear,
          approximate: asBoolean(params.birthApprox) ?? false,
          place: asString(params.birthPlace),
          parish: asString(params.parish),
          jurisdictionParent: asString(params.jurisdictionParent),
        }
      : undefined;

  const death: EventFact | undefined =
    deathYear !== undefined || params.deathPlace
      ? { year: deathYear, place: asString(params.deathPlace) }
      : undefined;

  const dir = resolveWorkspaceDir(asString(args.dir));

  const outcome = withWorkspaceLock(dir, () => {
    const archive = loadArchive(dir);
    const before = computeArchiveStats(archive);
    const id = nextSequentialId("P", Object.keys(archive.persons));
    const now = new Date().toISOString();
    const noteText = asString(params.note);

    const useVault = archive.config.privateLivingMode && living;
    const person: Person = {
      id,
      givenName: useVault ? "Familiar" : given,
      paterno: useVault ? "Vivo" : paterno,
      materno: useVault ? "" : materno,
      variants: useVault ? [] : variants,
      sex: sexRaw as Sex,
      living,
      livingVaultRef: useVault ? id : undefined,
      birth: useVault ? undefined : birth,
      death,
      notes: noteText && !useVault ? [wrapUntrusted(noteText)] : [],
      createdAt: now,
      updatedAt: now,
    };

    if (dryRun) {
      const clone = structuredClone(archive);
      clone.persons[id] = person;
      if (setAsRoot || !clone.config.rootPersonId) clone.config.rootPersonId = id;
      return {
        person,
        before,
        after: computeArchiveStats(clone),
        vaultStored: useVault,
        revision: archive.config.revision,
      };
    }

    if (useVault) {
      saveLivingVaultEntry(dir, {
        personId: id,
        givenName: given,
        paterno,
        materno,
        variants,
        birth,
        birthDate: birthYear ? String(birthYear) : undefined,
        notes: noteText,
      });
    }

    archive.persons[id] = person;
    if (setAsRoot || !archive.config.rootPersonId) archive.config.rootPersonId = id;
    saveArchive(dir, archive, "person.add", `raices person add ${id}`, {
      personId: id,
      living,
      vaultStored: useVault,
    });
    return {
      person,
      before,
      after: computeArchiveStats(archive),
      vaultStored: useVault,
      revision: archive.config.revision,
    };
  });

  const safeDir = sanitizeNextStepArg(dir);
  const nextSteps: NextStep[] = [
    {
      cmd: `raices source add --dir ${safeDir} --title "Testimonio familiar" --kind oral --informant "Familiar" --act "Entrevista inicial"`,
      why: "Registrar la fuente que respalda la filiación",
    },
    {
      cmd: `raices person get ${outcome.person.id} --dir ${safeDir}`,
      why: `Ver el dossier compacto de ${outcome.person.id}`,
    },
  ];

  emitSuccess(
    { person: outcome.person, stats: outcome.after, vaultStored: outcome.vaultStored, dryRun },
    { revision: outcome.revision, dryRun },
    nextSteps,
    outOpts,
    () => {
      const label = outcome.vaultStored
        ? `${outcome.person.id} [bóveda privada]`
        : `${outcome.person.id} ${formatPersonName(outcome.person)}`;
      if (dryRun)
        return `${warn("[dry-run]")} Se agregaría ${bold(label)} (vivo=${outcome.person.living}).`;
      return formatDeltaLine(`+1 persona ${label}`, outcome.before, outcome.after);
    },
  );
  return 0;
}

function handleGet(args: ParsedArgs, outOpts: OutputOptions): number {
  const params = mergeParams<{ id?: string; depth?: number }>(args, ["id", "depth"]);
  const id = asString(args._[2]) ?? requireString(params.id, "id", "raices person get P-001");
  const depth = Math.min(2, Math.max(1, asNumber(params.depth, "depth") ?? 1));
  const dir = resolveWorkspaceDir(asString(args.dir));
  const archive = loadArchive(dir);
  const person = archive.persons[id];
  if (!person) {
    throw new AppError("PERSON_NOT_FOUND", {
      name: "PersonNotFoundError",
      human: `No existe la persona ${id}.`,
      hint: `Ejecuta \`raices person list --dir ${dir}\` para ver los IDs registrados.`,
      exitCode: 2,
    });
  }

  const allEdges = Object.values(archive.edges);
  const parents = allEdges
    .filter((e) => e.childId === id)
    .map((e) => ({
      edgeId: e.id,
      role: e.role,
      parentId: e.parentId,
      parentName: archive.persons[e.parentId]
        ? formatPersonName(archive.persons[e.parentId] as Person)
        : e.parentId,
      grade: e.grade,
      sourceIds: e.evidence.map((ev) => ev.sourceId),
      openConflicts: e.conflicts.filter((c) => !c.resolved).length,
      reasons: e.gradeReasons,
    }));

  const children = allEdges
    .filter((e) => e.parentId === id)
    .map((e) => ({
      edgeId: e.id,
      role: e.role,
      childId: e.childId,
      childName: archive.persons[e.childId]
        ? formatPersonName(archive.persons[e.childId] as Person)
        : e.childId,
      grade: e.grade,
    }));

  const sourceIds = new Set<string>();
  for (const e of allEdges) {
    if (e.childId === id || e.parentId === id) {
      for (const ev of e.evidence) sourceIds.add(ev.sourceId);
    }
  }
  const grandparents =
    depth >= 2
      ? parents.flatMap((par) =>
          allEdges
            .filter((e) => e.childId === par.parentId)
            .map((e) => ({
              viaParentId: par.parentId,
              edgeId: e.id,
              role: e.role,
              grandparentId: e.parentId,
              grade: e.grade,
            })),
        )
      : [];

  const sources = [...sourceIds]
    .map((sid) => archive.sources[sid])
    .filter((s): s is NonNullable<typeof s> => Boolean(s));

  const missingRoles = (["father", "mother"] as const).filter(
    (r) => !parents.some((p) => p.role === r),
  );

  const safeDir = sanitizeNextStepArg(dir);
  const nextSteps: NextStep[] = [];
  if (missingRoles.length > 0) {
    nextSteps.push({
      cmd: `raices catalog check --country PE --place "${sanitizeNextStepArg(person.birth?.place ?? "Lima")}" --years ${person.birth?.year ? `${person.birth.year - 35}:${person.birth.year}` : "1880:1940"}`,
      why: `Verificar archivos disponibles para ubicar ${missingRoles.join("/")} de ${id}`,
    });
  }
  if (parents.some((p) => p.grade === "G0" || p.grade === "G1" || p.grade === "G2")) {
    nextSteps.push({
      cmd: `raices tree audit --dir ${safeDir}`,
      why: "Revisar cómo fortalecer el eslabón más débil hacia G3/G4",
    });
  }

  emitSuccess(
    { person, parents, children, grandparents, sources, missingRoles },
    { depth, revision: archive.config.revision },
    nextSteps,
    outOpts,
    () => {
      const vault = loadLivingVault(dir);
      const lines = [
        `${bold(person.id)} ${bold(formatPersonName(person, vault))} ${person.living ? muted("[vivo]") : muted("[fallecido]")}`,
        `Apellidos: paterno=${person.paterno || "-"} | materno=${person.materno || "-"}${person.variants.length ? ` | variantes=${person.variants.join(", ")}` : ""}`,
      ];
      if (person.birth) {
        lines.push(
          `Nacimiento: ${person.birth.approximate ? "ca. " : ""}${person.birth.year ?? "?"} ${person.birth.place ?? ""}`.trim(),
        );
      }
      if (person.death) {
        lines.push(`Defunción: ${person.death.year ?? "?"} ${person.death.place ?? ""}`.trim());
      }
      lines.push("", bold(`Progenitores (${parents.length}):`));
      if (parents.length === 0) {
        lines.push(`  ${muted("Ninguno registrado aún.")}`);
      } else {
        for (const p of parents) {
          lines.push(
            `  - [${p.role}] ${bold(p.parentId)} ${p.parentName} ${styleGrade(p.grade)} ${dim(`(${p.edgeId})`)}`,
          );
        }
      }
      if (missingRoles.length > 0) {
        lines.push(`  ${warn("Falta:")} ${missingRoles.join(", ")}`);
      }
      if (children.length > 0) {
        lines.push("", bold(`Hijos (${children.length}):`));
        for (const c of children) {
          lines.push(`  - ${bold(c.childId)} ${c.childName} ${styleGrade(c.grade)}`);
        }
      }
      if (sources.length > 0) {
        lines.push("", bold(`Fuentes vinculadas (${sources.length}):`));
        for (const s of sources) {
          lines.push(`  - ${bold(s.id)} [${s.kind}] ${s.title}${s.folio ? ` (${s.folio})` : ""}`);
        }
      }
      return lines.join("\n");
    },
  );
  return 0;
}

function handleList(args: ParsedArgs, outOpts: OutputOptions): number {
  const params = mergeParams<{ living?: boolean; surname?: string }>(args, ["living", "surname"]);
  const dir = resolveWorkspaceDir(asString(args.dir));
  const archive = loadArchive(dir);
  const livingFilter = asBoolean(params.living);
  const surnameFilter = asString(params.surname)?.toLowerCase();

  const items = Object.values(archive.persons)
    .sort((a, b) => a.id.localeCompare(b.id))
    .filter((p) => {
      if (livingFilter !== undefined && p.living !== livingFilter) return false;
      if (surnameFilter) {
        const hay = [p.paterno, p.materno, ...p.variants].join(" ").toLowerCase();
        if (!hay.includes(surnameFilter)) return false;
      }
      return true;
    })
    .map((p) => ({
      id: p.id,
      fullName: formatPersonName(p),
      paterno: p.paterno,
      materno: p.materno,
      sex: p.sex,
      living: p.living,
      birthYear: p.birth?.year,
      birthPlace: p.birth?.place,
      deathYear: p.death?.year,
    }));

  const safeDir = sanitizeNextStepArg(dir);
  const nextSteps: NextStep[] = items[0]
    ? [
        {
          cmd: `raices person get ${items[0].id} --dir ${safeDir}`,
          why: `Ver dossier compacto de ${items[0].id}`,
        },
      ]
    : [
        {
          cmd: `raices person add --dir ${safeDir} --given "Nombre" --paterno "Paterno" --root`,
          why: "Agregar la primera persona",
        },
      ];

  emitSuccess(
    { total: items.length, items },
    { revision: archive.config.revision },
    nextSteps,
    outOpts,
    () => {
      if (items.length === 0) return `${ok("✓")} 0 personas encontradas con ese filtro.`;
      const rows = items.map((p) => [
        bold(p.id),
        p.fullName,
        p.living ? muted("vivo") : "fallecido",
        p.birthYear ? String(p.birthYear) : "-",
        p.birthPlace ?? "-",
      ]);
      return renderAlignedTable(["ID", "Nombre", "Estado", "Nac.", "Lugar"], rows);
    },
  );
  return 0;
}
