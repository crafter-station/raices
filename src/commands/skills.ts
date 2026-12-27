import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import type { ParsedArgs } from "../cli/foundation/argv.js";
import { AppError } from "../cli/foundation/error-map.js";
import { bold, muted } from "../cli/platform/style.js";
import { emitSuccess, type OutputOptions, resolveMode } from "../core/envelope.js";
import { sanitizeNextStepArg } from "../core/sanitize.js";
import type { NextStep } from "../core/types.js";
import { CLI_VERSION } from "../core/version.js";
import { asBoolean, asString, asStringArray, mergeParams, renderAlignedTable } from "./helpers.js";

type SkillMeta = {
  name: string;
  description: string;
  path: string;
  references: string[];
};

export function resolveSkillDataRoot(): string {
  if (process.env.RAICES_SKILLS_DIR) {
    const custom = resolve(process.env.RAICES_SKILLS_DIR);
    if (existsSync(custom)) return custom;
  }
  const here = dirname(fileURLToPath(import.meta.url));
  const candidates = [
    resolve(here, "..", "skill-data"),
    resolve(here, "..", "..", "skill-data"),
    resolve(process.cwd(), "skill-data"),
  ];
  for (const cand of candidates) {
    if (existsSync(join(cand, "core", "SKILL.md"))) return cand;
  }
  throw new AppError("SKILLS_DIR_NOT_FOUND", {
    name: "SkillsDirNotFoundError",
    human: "No se encontró el directorio `skill-data/` embebido en esta instalación de raices.",
    hint: "Define `RAICES_SKILLS_DIR` o reinstala el paquete `raices`.",
    exitCode: 1,
  });
}

function parseFrontmatterDescription(markdown: string): string {
  const m = /^---\s*\n([\s\S]*?)\n---/.exec(markdown);
  if (!m?.[1]) return "";
  const desc = /^description:\s*(?:"([^"]+)"|'([^']+)'|(.+))$/m.exec(m[1]);
  return (desc?.[1] ?? desc?.[2] ?? desc?.[3] ?? "").trim();
}

function listBundledSkills(root: string): SkillMeta[] {
  const dirs = readdirSync(root)
    .filter((name) => {
      const full = join(root, name);
      return statSync(full).isDirectory() && existsSync(join(full, "SKILL.md"));
    })
    .sort((a, b) => (a === "core" ? -1 : b === "core" ? 1 : a.localeCompare(b)));

  return dirs.map((name) => {
    const dirPath = join(root, name);
    const md = readFileSync(join(dirPath, "SKILL.md"), "utf8");
    const refsDir = join(dirPath, "references");
    const references = existsSync(refsDir)
      ? readdirSync(refsDir)
          .filter((f) => f.endsWith(".md"))
          .sort()
      : [];
    return {
      name,
      description: parseFrontmatterDescription(md),
      path: dirPath,
      references,
    };
  });
}

function loadSkillRef(skillDir: string, refName: string): { ref: string; content: string } {
  const normalized = refName.replace(/^references\//, "").replace(/\.md$/, "");
  if (!/^[a-z0-9-]+$/i.test(normalized)) {
    throw new AppError("INVALID_SKILL_REF", {
      name: "InvalidSkillRefError",
      human: `Nombre de referencia inválido: ${refName}.`,
      hint: "Usa el nombre corto de la referencia (ej. `--ref interview` o `--ref epistemic-rules`).",
      exitCode: 2,
    });
  }
  const refPath = join(skillDir, "references", `${normalized}.md`);
  if (!existsSync(refPath)) {
    throw new AppError("SKILL_REF_NOT_FOUND", {
      name: "SkillRefNotFoundError",
      human: `No existe la referencia \`${normalized}\` en esta skill.`,
      hint: "Ejecuta `raices skills list` para ver las referencias disponibles.",
      exitCode: 2,
    });
  }
  return { ref: `references/${normalized}.md`, content: readFileSync(refPath, "utf8") };
}

export function runSkills(verb: string, args: ParsedArgs, outOpts: OutputOptions): number {
  const effectiveVerb = verb || "list";
  switch (effectiveVerb) {
    case "list":
      return handleList(args, outOpts);
    case "get":
      return handleGet(args, outOpts);
    case "path":
      return handlePath(args, outOpts);
    default:
      throw new AppError("UNKNOWN_VERB", {
        name: "UnknownVerbError",
        human: `Subcomando desconocido para \`skills\`: ${effectiveVerb}.`,
        hint: "Usa `raices skills list`, `raices skills get core` o `raices skills path [name]`.",
        exitCode: 2,
      });
  }
}

function handleList(args: ParsedArgs, outOpts: OutputOptions): number {
  mergeParams(args, []);
  const root = resolveSkillDataRoot();
  const items = listBundledSkills(root);

  const nextSteps: NextStep[] = [
    { cmd: "raices skills get core", why: "Cargar la guía operativa vigente de esta versión" },
    { cmd: "raices skills get peru", why: "Cargar el playbook probado de archivos de Perú" },
  ];

  emitSuccess(
    { cliVersion: CLI_VERSION, total: items.length, items },
    { skillsRoot: root },
    nextSteps,
    outOpts,
    () => {
      const rows = items.map((it) => [
        bold(it.name),
        it.references.length > 0
          ? it.references.map((r) => r.replace(/\.md$/, "")).join(", ")
          : "-",
        it.description,
      ]);
      return [
        `${bold("Skills embebidas en raices")} ${muted(`v${CLI_VERSION}`)}`,
        "",
        renderAlignedTable(["Skill", "Referencias", "Descripcion"], rows, { maxColWidth: 64 }),
      ].join("\n");
    },
  );
  return 0;
}

function handleGet(args: ParsedArgs, outOpts: OutputOptions): number {
  const params = mergeParams<{
    name?: string | string[];
    full?: boolean;
    ref?: string | string[];
    all?: boolean;
    raw?: boolean;
  }>(args, ["name", "full", "ref", "all", "raw"]);

  const root = resolveSkillDataRoot();
  const available = listBundledSkills(root);
  const byName = new Map(available.map((s) => [s.name, s]));

  const wantAll = asBoolean(params.all) ?? false;
  const wantFull = asBoolean(params.full) ?? false;
  const wantRaw = asBoolean(params.raw) ?? false;
  const refs = asStringArray(params.ref);

  const positionalNames = args._.slice(2)
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  const paramNames = asStringArray(params.name).map((s) => s.toLowerCase());
  const requested = wantAll
    ? available.map((s) => s.name)
    : [...new Set([...positionalNames, ...paramNames])];

  if (requested.length === 0) {
    throw new AppError("MISSING_SKILL_NAME", {
      name: "MissingSkillNameError",
      human: "Especifica al menos una skill (ej. `raices skills get core`) o pasa `--all`.",
      hint: `Skills disponibles: ${available.map((s) => s.name).join(", ")}.`,
      exitCode: 2,
    });
  }

  const payloads: {
    name: string;
    cliVersion: string;
    content: string;
    references: { ref: string; content: string }[];
  }[] = [];

  for (const name of requested) {
    const meta = byName.get(name);
    if (!meta) {
      throw new AppError("SKILL_NOT_FOUND", {
        name: "SkillNotFoundError",
        human: `Skill desconocida: ${name}.`,
        hint: `Disponibles en esta versión: ${available.map((s) => s.name).join(", ")}.`,
        exitCode: 2,
      });
    }

    if (refs.length > 0) {
      const loadedRefs = refs.map((r) => loadSkillRef(meta.path, r));
      payloads.push({
        name,
        cliVersion: CLI_VERSION,
        content: loadedRefs.map((r) => r.content).join("\n\n---\n\n"),
        references: loadedRefs,
      });
      continue;
    }

    const baseContent = readFileSync(join(meta.path, "SKILL.md"), "utf8");
    const loadedRefs = wantFull ? meta.references.map((r) => loadSkillRef(meta.path, r)) : [];
    const combined =
      loadedRefs.length > 0
        ? [baseContent, ...loadedRefs.map((r) => `<!-- ${r.ref} -->\n\n${r.content}`)].join(
            "\n\n---\n\n",
          )
        : baseContent;

    payloads.push({
      name,
      cliVersion: CLI_VERSION,
      content: combined,
      references: loadedRefs,
    });
  }

  if (wantRaw && !outOpts.json) {
    process.stdout.write(
      `${payloads
        .map((p) => p.content)
        .join("\n\n===\n\n")
        .trimEnd()}\n`,
    );
    return 0;
  }

  const first = payloads[0];
  const nextSteps: NextStep[] =
    first?.name === "core" && !wantFull && refs.length === 0
      ? [
          {
            cmd: "raices skills get core --full",
            why: "Cargar también entrevista, reglas G0-G4 y apellidos hispanos",
          },
          { cmd: "raices skills get peru", why: "Cargar la guía probada de archivos de Perú" },
        ]
      : [{ cmd: "raices schema", why: "Inspeccionar el contrato JSON de todos los comandos" }];

  const data =
    payloads.length === 1 && first
      ? first
      : { cliVersion: CLI_VERSION, total: payloads.length, items: payloads };

  if (resolveMode(outOpts) === "human") {
    process.stdout.write(
      `${payloads
        .map((p) => p.content)
        .join("\n\n===\n\n")
        .trimEnd()}\n`,
    );
    return 0;
  }

  emitSuccess(data, { cliVersion: CLI_VERSION, full: wantFull }, nextSteps, outOpts, () => "");
  return 0;
}

function handlePath(args: ParsedArgs, outOpts: OutputOptions): number {
  const params = mergeParams<{ name?: string }>(args, ["name"]);
  const root = resolveSkillDataRoot();
  const name = asString(args._[2])?.toLowerCase() ?? asString(params.name)?.toLowerCase();

  let targetPath = root;
  if (name) {
    const candidate = join(root, name);
    if (!existsSync(join(candidate, "SKILL.md"))) {
      throw new AppError("SKILL_NOT_FOUND", {
        name: "SkillNotFoundError",
        human: `No existe la skill embebida: ${name}.`,
        hint: "Ejecuta `raices skills list` para ver los nombres válidos.",
        exitCode: 2,
      });
    }
    targetPath = candidate;
  }

  emitSuccess(
    { name: name ?? "all", path: targetPath },
    { cliVersion: CLI_VERSION },
    [
      {
        cmd: `raices skills get ${sanitizeNextStepArg(name ?? "core")}`,
        why: "Leer el contenido de la skill desde la CLI",
      },
    ],
    outOpts,
    () => targetPath,
  );
  return 0;
}
