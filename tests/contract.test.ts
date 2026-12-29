import { describe, expect, test } from "bun:test";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { runCli } from "../src/cli.js";
import { COMMAND_SCHEMAS, getCommandSchema } from "../src/commands/registry.js";

async function captureRun(
  argv: string[],
): Promise<{ code: number; stdout: string; stderr: string }> {
  let stdout = "";
  let stderr = "";
  const origOut = process.stdout.write.bind(process.stdout);
  const origErr = process.stderr.write.bind(process.stderr);
  process.stdout.write = ((chunk: string | Uint8Array) => {
    stdout += typeof chunk === "string" ? chunk : Buffer.from(chunk).toString("utf8");
    return true;
  }) as typeof process.stdout.write;
  process.stderr.write = ((chunk: string | Uint8Array) => {
    stderr += typeof chunk === "string" ? chunk : Buffer.from(chunk).toString("utf8");
    return true;
  }) as typeof process.stderr.write;

  try {
    const code = await runCli(argv);
    return { code, stdout, stderr };
  } finally {
    process.stdout.write = origOut;
    process.stderr.write = origErr;
  }
}

describe("contract & schema parity", () => {
  test("every registered command has a unique schema id and noun-verb pair", () => {
    const ids = new Set<string>();
    const pairs = new Set<string>();
    for (const c of COMMAND_SCHEMAS) {
      expect(ids.has(c.id)).toBe(false);
      ids.add(c.id);
      const pair = `${c.noun}:${c.verb}`;
      expect(pairs.has(pair)).toBe(false);
      pairs.add(pair);
      expect(getCommandSchema(c.id)?.id).toBe(c.id);
    }
    expect(COMMAND_SCHEMAS.length).toBe(27);
  });

  test("embedded evergreen skills list, get (--full, --ref, --all, --raw), path and ref traversal rejection", async () => {
    const listed = await captureRun(["skills", "list", "--json"]);
    expect(listed.code).toBe(0);
    const listJson = JSON.parse(listed.stdout);
    expect(listJson.data.items.map((x: { name: string }) => x.name)).toEqual([
      "core",
      "latam",
      "peru",
    ]);

    const core = await captureRun(["skills", "get", "core", "--json"]);
    expect(core.code).toBe(0);
    expect(JSON.parse(core.stdout).data.content).toContain("# raices core");

    const full = await captureRun(["skills", "get", "core", "--full", "--json"]);
    expect(full.code).toBe(0);
    const fullData = JSON.parse(full.stdout).data;
    expect(fullData.references.length).toBe(4);
    expect(fullData.references.map((r: { ref: string }) => r.ref)).toContain(
      "references/familysearch.md",
    );
    expect(fullData.content).toContain("Entrevista inicial");

    const oneRef = await captureRun([
      "skills",
      "get",
      "core",
      "--ref",
      "epistemic-rules",
      "--json",
    ]);
    expect(oneRef.code).toBe(0);
    expect(JSON.parse(oneRef.stdout).data.content).toContain("Reglas epistemicas");

    const fsRef = await captureRun(["skills", "get", "core", "--ref", "familysearch", "--json"]);
    expect(fsRef.code).toBe(0);
    const fsContent = JSON.parse(fsRef.stdout).data.content as string;
    expect(fsContent).toContain("--place");
    expect(fsContent).toContain("--record");
    expect(fsContent).toContain("--text");
    expect(fsContent).not.toContain("--source ");
    expect(fsContent).not.toContain("--query ");
    expect(fsContent).not.toContain("--summary ");

    const badRef = await captureRun([
      "skills",
      "get",
      "core",
      "--ref",
      "../../etc/passwd",
      "--json",
    ]);
    expect(badRef.code).toBe(2);
    expect(JSON.parse(badRef.stdout).error.code).toBe("INVALID_SKILL_REF");

    const rawOut = await captureRun(["skills", "get", "peru", "--raw"]);
    expect(rawOut.code).toBe(0);
    expect(rawOut.stdout.startsWith("---\nname: peru")).toBe(true);

    const allOut = await captureRun(["skills", "get", "--all", "--json"]);
    expect(allOut.code).toBe(0);
    expect(JSON.parse(allOut.stdout).data.total).toBe(3);

    const pathOut = await captureRun(["skills", "path", "core", "--json"]);
    expect(pathOut.code).toBe(0);
    expect(existsSync(join(JSON.parse(pathOut.stdout).data.path, "SKILL.md"))).toBe(true);
  });

  test("schema supports bare, positional, `schema get <op>` and `--operation <op>` with zero ANSI", async () => {
    const res = await captureRun(["schema", "--json"]);
    expect(res.code).toBe(0);
    // eslint-disable-next-line no-control-regex -- assert zero ANSI in JSON mode
    expect(/\x1b\[/.test(res.stdout)).toBe(false);
    const parsed = JSON.parse(res.stdout);
    expect(parsed.version).toBe(1);
    expect(parsed.ok).toBe(true);
    expect(parsed.data.total).toBe(COMMAND_SCHEMAS.length);

    const byGet = await captureRun(["schema", "get", "edge-resolve", "--json"]);
    expect(byGet.code).toBe(0);
    expect(JSON.parse(byGet.stdout).data.command.id).toBe("edge-resolve");

    const byFlag = await captureRun(["schema", "--operation", "edge-add", "--json"]);
    expect(byFlag.code).toBe(0);
    expect(JSON.parse(byFlag.stdout).data.command.id).toBe("edge-add");
  });

  test("--params honors dryRun and dir without mutating disk, and --json before positional works", async () => {
    const dir = mkdtempSync(join(tmpdir(), "raices-contract-"));
    const otherDir = join(dir, "other-tree");
    try {
      const initRes = await captureRun(["--json", "tree", "init", "--dir", dir]);
      expect(initRes.code).toBe(0);

      // dryRun inside --params must NOT write to disk
      const dryRes = await captureRun([
        "person",
        "add",
        "--params",
        JSON.stringify({ dir, dryRun: true, given: "Fantasma", paterno: "Prueba" }),
        "--json",
      ]);
      expect(dryRes.code).toBe(0);
      expect(JSON.parse(dryRes.stdout).data.dryRun).toBe(true);
      const afterDry = JSON.parse(readFileSync(join(dir, "archive.json"), "utf8"));
      expect(Object.keys(afterDry.persons).length).toBe(0);

      // dir inside --params initializes otherDir cleanly
      const initOther = await captureRun([
        "tree",
        "init",
        "--params",
        JSON.stringify({ dir: otherDir, title: "Otro Arbol" }),
        "--json",
      ]);
      expect(initOther.code).toBe(0);
      expect(existsSync(join(otherDir, "archive.json"))).toBe(true);

      const badFlag = await captureRun(["person", "list", "--dir", dir, "--bogus-flag", "--json"]);
      expect(badFlag.code).toBe(2);
      expect(JSON.parse(badFlag.stdout).error.code).toBe("UNKNOWN_FLAG");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test("subcommand --help renders kebab-case flags and prints --dir once", async () => {
    const initHelp = await captureRun(["tree", "init", "--help"]);
    expect(initHelp.code).toBe(0);
    expect(initHelp.stdout).toContain("--private-living");
    expect(initHelp.stdout).toContain("--dry-run");
    expect(initHelp.stdout).not.toContain("--privateLiving");
    expect(initHelp.stdout).not.toContain("--dryRun");
    expect((initHelp.stdout.match(/^\s+--dir\b/gm) ?? []).length).toBe(1);

    const personHelp = await captureRun(["person", "add", "--help"]);
    expect(personHelp.code).toBe(0);
    expect(personHelp.stdout).toContain("--birth-year");
    expect(personHelp.stdout).toContain("--jurisdiction-parent");
    expect(personHelp.stdout).not.toContain("--birthYear");
  });

  test("invalid --fields on mutating command fails BEFORE writing to disk", async () => {
    const dir = mkdtempSync(join(tmpdir(), "raices-fields-"));
    try {
      await captureRun(["tree", "init", "--dir", dir, "--json"]);

      const failMut = await captureRun([
        "person",
        "add",
        "--dir",
        dir,
        "--given",
        "NoDebeGuardarse",
        "--fields",
        "campoInexistente",
        "--json",
      ]);
      expect(failMut.code).toBe(2);
      expect(JSON.parse(failMut.stdout).error.code).toBe("UNKNOWN_FIELD");
      const raw = JSON.parse(readFileSync(join(dir, "archive.json"), "utf8"));
      expect(Object.keys(raw.persons).length).toBe(0);

      await captureRun([
        "person",
        "add",
        "--dir",
        dir,
        "--given",
        "Pedro",
        "--paterno",
        "Flores",
        "--json",
      ]);
      const okRes = await captureRun([
        "person",
        "list",
        "--dir",
        dir,
        "--fields",
        "id,paterno",
        "--json",
      ]);
      expect(okRes.code).toBe(0);
      expect(Object.keys(JSON.parse(okRes.stdout).data.items[0])).toEqual(["id", "paterno"]);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test("person update enriches fields, enforces chronology against edges and honors --dry-run", async () => {
    const dir = mkdtempSync(join(tmpdir(), "raices-person-update-"));
    try {
      await captureRun(["tree", "init", "--dir", dir, "--json"]);
      await captureRun([
        "person",
        "add",
        "--dir",
        dir,
        "--given",
        "Fiorella",
        "--paterno",
        "Cortez",
        "--materno",
        "Rosas",
        "--variant",
        "Cortes",
        "--birth-year",
        "2000",
        "--root",
        "--json",
      ]);
      await captureRun([
        "person",
        "add",
        "--dir",
        dir,
        "--given",
        "Carlos",
        "--paterno",
        "Cortez",
        "--birth-year",
        "1970",
        "--json",
      ]);
      await captureRun([
        "source",
        "add",
        "--dir",
        dir,
        "--title",
        "Oral",
        "--kind",
        "oral",
        "--informant",
        "Familiar",
        "--act",
        "Entrevista",
        "--json",
      ]);
      await captureRun([
        "edge",
        "add",
        "--dir",
        dir,
        "--child",
        "P-001",
        "--parent",
        "P-002",
        "--role",
        "father",
        "--source",
        "S-001",
        "--states",
        "directa",
        "--json",
      ]);

      // No fields fails with NOTHING_TO_UPDATE
      const noop = await captureRun(["person", "update", "P-001", "--dir", dir, "--json"]);
      expect(noop.code).toBe(2);
      expect(JSON.parse(noop.stdout).error.code).toBe("NOTHING_TO_UPDATE");

      // Dry-run does not mutate disk
      const dry = await captureRun([
        "person",
        "update",
        "P-001",
        "--dir",
        dir,
        "--given",
        "Ingrid Fiorella",
        "--dry-run",
        "--json",
      ]);
      expect(dry.code).toBe(0);
      expect(JSON.parse(dry.stdout).data.person.givenName).toBe("Ingrid Fiorella");
      const rawBefore = JSON.parse(readFileSync(join(dir, "archive.json"), "utf8"));
      expect(rawBefore.persons["P-001"].givenName).toBe("Fiorella");

      // Real update merges birth, deduplicates variants, appends note
      const upd = await captureRun([
        "person",
        "update",
        "P-001",
        "--dir",
        dir,
        "--given",
        "Ingrid Fiorella",
        "--variant",
        "Cortes,Cortéz",
        "--birth-place",
        "Tarma, Junin",
        "--parish",
        "Santa Ana de Tarma",
        "--note",
        "Nombre completo confirmado en publicacion UNMSM",
        "--json",
      ]);
      expect(upd.code).toBe(0);
      const p1 = JSON.parse(upd.stdout).data.person;
      expect(p1.givenName).toBe("Ingrid Fiorella");
      expect(p1.variants).toEqual(["Cortes", "Cortéz"]);
      expect(p1.birth.year).toBe(2000);
      expect(p1.birth.place).toBe("Tarma, Junin");
      expect(p1.birth.parish).toBe("Santa Ana de Tarma");
      expect(p1.notes.length).toBe(1);
      expect(p1.notes[0].untrusted).toBe(true);

      // Impossible dates on self rejected
      const badSelf = await captureRun([
        "person",
        "update",
        "P-002",
        "--dir",
        dir,
        "--death-year",
        "1960",
        "--json",
      ]);
      expect(badSelf.code).toBe(2);
      expect(JSON.parse(badSelf.stdout).error.code).toBe("IMPOSSIBLE_DATES");

      // Impossible chronology against existing edge E-001 rejected
      const badEdge = await captureRun([
        "person",
        "update",
        "P-002",
        "--dir",
        dir,
        "--birth-year",
        "1995",
        "--json",
      ]);
      expect(badEdge.code).toBe(2);
      expect(JSON.parse(badEdge.stdout).error.code).toBe("IMPOSSIBLE_CHRONOLOGY");

      // Setting death-year flips living to false automatically
      const deceased = await captureRun([
        "person",
        "update",
        "P-002",
        "--dir",
        dir,
        "--death-year",
        "2024",
        "--death-place",
        "Tarma",
        "--json",
      ]);
      expect(deceased.code).toBe(0);
      expect(JSON.parse(deceased.stdout).data.person.living).toBe(false);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test("edge add --conflict preserves commas inside prose sentences and supports repeatable --conflict", async () => {
    const dir = mkdtempSync(join(tmpdir(), "raices-conflict-comma-"));
    try {
      await captureRun(["tree", "init", "--dir", dir, "--json"]);
      await captureRun([
        "person",
        "add",
        "--dir",
        dir,
        "--given",
        "Felisa",
        "--paterno",
        "Gallegos",
        "--materno",
        "Pillaca",
        "--death-year",
        "1999",
        "--json",
      ]);
      await captureRun([
        "person",
        "add",
        "--dir",
        dir,
        "--given",
        "Nicanor",
        "--paterno",
        "Godos",
        "--living=false",
        "--json",
      ]);
      await captureRun([
        "source",
        "add",
        "--dir",
        dir,
        "--title",
        "Testimonio",
        "--kind",
        "oral",
        "--informant",
        "Familia",
        "--act",
        "Entrevista",
        "--json",
      ]);

      const one = await captureRun([
        "edge",
        "add",
        "--dir",
        dir,
        "--child",
        "P-001",
        "--parent",
        "P-002",
        "--role",
        "father",
        "--source",
        "S-001",
        "--states",
        "directa",
        "--conflict",
        "Tradicion oral reporta Nicanor, mientras en Laramate figura Saturnino; pendiente acta.",
        "--json",
      ]);
      expect(one.code).toBe(0);
      const edge1 = JSON.parse(one.stdout).data.edge;
      expect(edge1.conflicts.length).toBe(1);
      expect(edge1.conflicts[0].description).toBe(
        "Tradicion oral reporta Nicanor, mientras en Laramate figura Saturnino; pendiente acta.",
      );

      const two = await captureRun([
        "edge",
        "add",
        "--dir",
        dir,
        "--child",
        "P-001",
        "--parent",
        "P-002",
        "--role",
        "father",
        "--source",
        "S-001",
        "--states",
        "directa",
        "--conflict",
        "Conflicto A, con coma",
        "--conflict",
        "Conflicto B, tambien con coma",
        "--json",
      ]);
      expect(two.code).toBe(0);
      const edge2 = JSON.parse(two.stdout).data.edge;
      expect(edge2.conflicts.length).toBe(3);
      expect(edge2.conflicts[1].description).toBe("Conflicto A, con coma");
      expect(edge2.conflicts[2].description).toBe("Conflicto B, tambien con coma");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test("verify blind nextSteps resolves actual linked edges", async () => {
    const dir = mkdtempSync(join(tmpdir(), "raices-blind-next-"));
    const outDir = join(dir, "blind-out");
    const pngPath = join(dir, "scan.png");
    const minimalPng = Buffer.from(
      "89504e470d0a1a0a0000000d4948445200000001000000010802000000907753de0000000c49444154789c63f8cfc000000301010018dd8db00000000049454e44ae426082",
      "hex",
    );
    try {
      const { writeFileSync } = await import("node:fs");
      writeFileSync(pngPath, minimalPng);
      await captureRun(["tree", "init", "--dir", dir, "--json"]);
      await captureRun([
        "person",
        "add",
        "--dir",
        dir,
        "--given",
        "Raiz",
        "--paterno",
        "Uno",
        "--json",
      ]);
      await captureRun([
        "person",
        "add",
        "--dir",
        dir,
        "--given",
        "Madre",
        "--paterno",
        "Dos",
        "--json",
      ]);
      await captureRun([
        "person",
        "add",
        "--dir",
        dir,
        "--given",
        "Primitiva",
        "--paterno",
        "Garayar",
        "--death-year",
        "1919",
        "--json",
      ]);
      await captureRun([
        "person",
        "add",
        "--dir",
        dir,
        "--given",
        "Luis",
        "--paterno",
        "Garayar",
        "--birth-year",
        "1864",
        "--living=false",
        "--json",
      ]);
      await captureRun([
        "source",
        "add",
        "--dir",
        dir,
        "--title",
        "Acta Palpa 1919",
        "--kind",
        "imagen",
        "--informant",
        "Parroquia Palpa",
        "--act",
        "Defuncion 1919",
        "--folio",
        "f.61 #251",
        "--file",
        pngPath,
        "--quote",
        "hija legitima de Luis Garayar",
        "--json",
      ]);
      await captureRun([
        "edge",
        "add",
        "--dir",
        dir,
        "--child",
        "P-003",
        "--parent",
        "P-004",
        "--role",
        "father",
        "--source",
        "S-001",
        "--states",
        "directa",
        "--json",
      ]);

      const blind = await captureRun([
        "verify",
        "blind",
        "--dir",
        dir,
        "--source",
        "S-001",
        "--out",
        outDir,
        "--json",
      ]);
      expect(blind.code).toBe(0);
      const parsed = JSON.parse(blind.stdout);
      expect(parsed.nextSteps[0].cmd).toContain("--child P-003 --parent P-004 --source S-001");
      expect(parsed.nextSteps[0].cmd).not.toContain("P-001");
      expect(parsed.nextSteps[0].cmd).not.toContain("google/gemini-4-neon");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test("catalog covers Lucanas/Laramate, Palpa and Yauyos without leaking Palpa into Huancavelica", async () => {
    for (const [place, expectedId] of [
      ["Laramate", "pe-ayacucho-lucanas-parinacochas"],
      ["Palpa", "pe-ica-palpa-parroquial"],
      ["Chocos", "pe-lima-yauyos-parroquial"],
    ] as const) {
      const cat = await captureRun([
        "catalog",
        "check",
        "--country",
        "PE",
        "--place",
        place,
        "--years",
        "1850:1930",
        "--json",
      ]);
      expect(cat.code).toBe(0);
      const ids = JSON.parse(cat.stdout).data.items.map((x: { id: string }) => x.id);
      expect(ids).toContain(expectedId);
    }

    const hvca = await captureRun([
      "catalog",
      "check",
      "--country",
      "PE",
      "--place",
      "Huancavelica",
      "--years",
      "1800:1850",
      "--json",
    ]);
    expect(hvca.code).toBe(0);
    const hvcaIds = JSON.parse(hvca.stdout).data.items.map((x: { id: string }) => x.id);
    expect(hvcaIds).not.toContain("pe-ica-palpa-parroquial");
    expect(hvcaIds).toContain("pe-sierra-sur-rural-parroquial");
  });

  test("source add nextSteps resolves real gaps/weakestLink and tree status separates directLine stats from collaterals", async () => {
    const dir = mkdtempSync(join(tmpdir(), "raices-directline-"));
    try {
      await captureRun(["tree", "init", "--dir", dir, "--json"]);

      // Empty archive uses placeholders, never hardcoded P-001/P-002
      const srcEmpty = await captureRun([
        "source",
        "add",
        "--dir",
        dir,
        "--title",
        "Fuente inicial",
        "--kind",
        "oral",
        "--informant",
        "Familia",
        "--act",
        "Entrevista 1",
        "--json",
      ]);
      expect(srcEmpty.code).toBe(0);
      const emptyNext = JSON.parse(srcEmpty.stdout).nextSteps[0].cmd as string;
      expect(emptyNext).toContain("--child <CHILD_ID> --parent <PARENT_ID>");
      expect(emptyNext).not.toContain("P-001");

      // Build root P-001 -> father P-002 (G2), father P-002 -> grandfather P-003 (G0), plus collateral sibling P-004 -> P-002 (G1)
      await captureRun([
        "person",
        "add",
        "--dir",
        dir,
        "--given",
        "Raiz",
        "--paterno",
        "Cortez",
        "--root",
        "--json",
      ]);
      await captureRun([
        "person",
        "add",
        "--dir",
        dir,
        "--given",
        "Padre",
        "--paterno",
        "Cortez",
        "--birth-year",
        "1960",
        "--json",
      ]);
      await captureRun([
        "person",
        "add",
        "--dir",
        dir,
        "--given",
        "Abuelo",
        "--paterno",
        "Cortez",
        "--birth-year",
        "1930",
        "--death-year",
        "2005",
        "--json",
      ]);
      await captureRun([
        "person",
        "add",
        "--dir",
        dir,
        "--given",
        "Hermana",
        "--paterno",
        "Cortez",
        "--birth-year",
        "1990",
        "--json",
      ]);
      await captureRun([
        "source",
        "add",
        "--dir",
        dir,
        "--title",
        "Indice civil",
        "--kind",
        "indice",
        "--informant",
        "Registro Civil",
        "--act",
        "Nacimiento 1995",
        "--json",
      ]);
      await captureRun([
        "source",
        "add",
        "--dir",
        dir,
        "--title",
        "FS Tree",
        "--kind",
        "arbol",
        "--informant",
        "FS",
        "--act",
        "Perfil",
        "--json",
      ]);

      await captureRun([
        "edge",
        "add",
        "--dir",
        dir,
        "--child",
        "P-001",
        "--parent",
        "P-002",
        "--role",
        "father",
        "--source",
        "S-002",
        "--states",
        "directa",
        "--json",
      ]);
      await captureRun([
        "edge",
        "add",
        "--dir",
        dir,
        "--child",
        "P-002",
        "--parent",
        "P-003",
        "--role",
        "father",
        "--source",
        "S-003",
        "--states",
        "indirecta",
        "--json",
      ]);
      await captureRun([
        "edge",
        "add",
        "--dir",
        dir,
        "--child",
        "P-004",
        "--parent",
        "P-002",
        "--role",
        "father",
        "--source",
        "S-001",
        "--states",
        "directa",
        "--json",
      ]);

      // Adding a new source should suggest the actual weakest link (P-002 -> P-003, G0), not P-001 -> P-002
      const srcFollowup = await captureRun([
        "source",
        "add",
        "--dir",
        dir,
        "--title",
        "Acta abuelo",
        "--kind",
        "indice",
        "--informant",
        "Registro Civil",
        "--act",
        "Defuncion 2005",
        "--json",
      ]);
      expect(srcFollowup.code).toBe(0);
      const followupNext = JSON.parse(srcFollowup.stdout).nextSteps[0].cmd as string;
      expect(followupNext).toContain("--child P-002 --parent P-003 --role father --source S-004");

      // tree status must expose directLine stats separately from collateral edges
      const status = await captureRun(["tree", "status", "--dir", dir, "--json"]);
      expect(status.code).toBe(0);
      const stats = JSON.parse(status.stdout).data.stats;
      expect(stats.edgesCount).toBe(3);
      expect(stats.documentedPct).toBe(33);
      expect(stats.directLine.ancestorsCount).toBe(2);
      expect(stats.directLine.edgesCount).toBe(2);
      expect(stats.directLine.documentedPct).toBe(50);
      expect(stats.directLine.byGrade.G2).toBe(1);
      expect(stats.directLine.byGrade.G0).toBe(1);
      expect(stats.directLine.byGrade.G1).toBe(0);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
