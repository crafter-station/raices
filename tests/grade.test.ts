import { describe, expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { runCli } from "../src/cli.js";

// Valid 1x1 PNG containing IHDR + IDAT + IEND
const VALID_PNG = Buffer.from(
  "89504e470d0a1a0a0000000d4948445200000001000000010802000000907753de0000000c4944415408d763f8ffff3f0005fe02fea7d646420000000049454e44ae426082",
  "hex",
);

async function runJson(argv: string[]): Promise<{ code: number; body: Record<string, unknown> }> {
  let stdout = "";
  const origOut = process.stdout.write.bind(process.stdout);
  process.stdout.write = ((chunk: string | Uint8Array) => {
    stdout += typeof chunk === "string" ? chunk : Buffer.from(chunk).toString("utf8");
    return true;
  }) as typeof process.stdout.write;
  try {
    const code = await runCli([...argv, "--json"]);
    return { code, body: JSON.parse(stdout) as Record<string, unknown> };
  } finally {
    process.stdout.write = origOut;
  }
}

describe("epistemic G0..G4 engine, anti-tamper and hard invariants", () => {
  test("rejects manual --grade/--verified and detects tampered grade in archive.json", async () => {
    const dir = mkdtempSync(join(tmpdir(), "raices-grade-"));
    try {
      await runJson(["tree", "init", "--dir", dir]);
      const r1 = await runJson([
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
        "--grade",
        "G4",
      ]);
      expect(r1.code).toBe(2);
      expect((r1.body.error as { code: string }).code).toBe("GRADE_IS_COMPUTED");

      await runJson([
        "person",
        "add",
        "--dir",
        dir,
        "--given",
        "Ana",
        "--paterno",
        "Flores",
        "--birth-year",
        "1920",
        "--death-year",
        "1990",
      ]);
      await runJson([
        "person",
        "add",
        "--dir",
        dir,
        "--given",
        "Luis",
        "--paterno",
        "Flores",
        "--birth-year",
        "1890",
        "--death-year",
        "1960",
      ]);
      await runJson([
        "source",
        "add",
        "--dir",
        dir,
        "--title",
        "Oral",
        "--kind",
        "oral",
        "--informant",
        "Tio",
        "--act",
        "Entrevista",
      ]);
      await runJson([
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
      ]);

      // Tamper archive.json directly to fake G4
      const archivePath = join(dir, "archive.json");
      const raw = JSON.parse(readFileSync(archivePath, "utf8"));
      raw.edges["E-001"].grade = "G4";
      writeFileSync(archivePath, JSON.stringify(raw, null, 2));

      const tampered = await runJson(["tree", "audit", "--dir", dir]);
      expect(tampered.code).toBe(2);
      expect((tampered.body.error as { code: string }).code).toBe("GRADE_TAMPERED");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test("same act collapses to 1 independence group, blind must match edge image, and cross-provider same-model fails", async () => {
    const dir = mkdtempSync(join(tmpdir(), "raices-ladder-"));
    const imgPath = join(dir, "acta1905.png");
    try {
      await runJson(["tree", "init", "--dir", dir]);
      writeFileSync(imgPath, VALID_PNG);

      await runJson([
        "person",
        "add",
        "--dir",
        dir,
        "--given",
        "Rosa",
        "--paterno",
        "Mendoza",
        "--birth-year",
        "1905",
        "--death-year",
        "1985",
      ]);
      await runJson([
        "person",
        "add",
        "--dir",
        dir,
        "--given",
        "Pedro",
        "--paterno",
        "Mendoza",
        "--birth-year",
        "1878",
        "--death-year",
        "1950",
      ]);

      // Index + image of SAME act with DIFFERENT informants MUST share 1 independenceGroup
      await runJson([
        "source",
        "add",
        "--dir",
        dir,
        "--title",
        "Indice FS bautismo 1905",
        "--kind",
        "indice",
        "--informant",
        "Indexador FS",
        "--act",
        "Bautismo 1905 F.12",
      ]);
      await runJson([
        "source",
        "add",
        "--dir",
        dir,
        "--title",
        "Escaneo bautismo 1905",
        "--kind",
        "imagen",
        "--informant",
        "Parroco",
        "--act",
        "Bautismo 1905 F.12",
        "--folio",
        "F.12 N.4",
        "--file",
        imgPath,
        "--quote",
        "Rosa hija legitima de Pedro Mendoza",
      ]);

      // Unlinked oral source
      await runJson([
        "source",
        "add",
        "--dir",
        dir,
        "--title",
        "Entrevista tia",
        "--kind",
        "oral",
        "--informant",
        "Tia",
        "--act",
        "Entrevista 2026",
      ]);

      // Passing --control-summary without --control-status fails
      const missingStatus = await runJson([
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
        "--control-summary",
        "Sin rivales",
      ]);
      expect(missingStatus.code).toBe(2);
      expect((missingStatus.body.error as { code: string }).code).toBe("CONTROL_STATUS_REQUIRED");

      await runJson([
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
      ]);
      const e3 = await runJson([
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
        "--control-summary",
        "0 otros Pedro Mendoza",
        "--control-status",
        "ok",
      ]);
      expect((e3.body.data as { edge: { grade: string } }).edge.grade).toBe("G3");

      // Blind check via openrouter/anthropic vs anthropic MUST fail as same family
      const proxySame = await runJson([
        "verify",
        "record",
        "--dir",
        dir,
        "--child",
        "P-001",
        "--parent",
        "P-002",
        "--source",
        "S-002",
        "--author-model",
        "openrouter/anthropic/claude-opus-5.6",
        "--reader-model",
        "anthropic/claude-fable-5.2",
        "--reading",
        "Rosa hija de Pedro",
        "--verdict",
        "agrees",
      ]);
      expect(proxySame.code).toBe(2);
      expect((proxySame.body.error as { code: string }).code).toBe("SAME_MODEL_FAMILY");

      // Blind check on non-image source S-003 MUST fail
      const oralBlind = await runJson([
        "verify",
        "record",
        "--dir",
        dir,
        "--child",
        "P-001",
        "--parent",
        "P-002",
        "--source",
        "S-003",
        "--author-model",
        "google/gemini-4-neon",
        "--reader-model",
        "anthropic/claude-opus-5.6",
        "--reading",
        "Oral",
        "--verdict",
        "agrees",
      ]);
      expect(oralBlind.code).toBe(2);
      expect((oralBlind.body.error as { code: string }).code).toBe("BLIND_REQUIRES_IMAGE");

      // Valid cross-family blind check on S-002 still stays G3 because S-001 & S-002 collapsed to 1 group!
      const stillG3 = await runJson([
        "verify",
        "record",
        "--dir",
        dir,
        "--child",
        "P-001",
        "--parent",
        "P-002",
        "--source",
        "S-002",
        "--author-model",
        "google/gemini-4-neon",
        "--reader-model",
        "anthropic/claude-opus-5.6",
        "--reading",
        "Rosa hija legitima de Pedro Mendoza",
        "--verdict",
        "agrees",
      ]);
      expect(stillG3.code).toBe(0);
      expect((stillG3.body.data as { edge: { grade: string } }).edge.grade).toBe("G3");

      // Now add truly independent 2nd group S-003 -> promotes to G4!
      const toG4 = await runJson([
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
        "S-003",
        "--states",
        "directa",
      ]);
      expect((toG4.body.data as { edge: { grade: string } }).edge.grade).toBe("G4");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test("competing biological fathers open conflict on both edges and edge resolve clears conflict", async () => {
    const dir = mkdtempSync(join(tmpdir(), "raices-rival-"));
    const imgPath = join(dir, "acta.png");
    try {
      await runJson(["tree", "init", "--dir", dir]);
      writeFileSync(imgPath, VALID_PNG);
      await runJson([
        "person",
        "add",
        "--dir",
        dir,
        "--given",
        "Hija",
        "--paterno",
        "Salazar",
        "--birth-year",
        "1920",
        "--death-year",
        "1990",
      ]);
      await runJson([
        "person",
        "add",
        "--dir",
        dir,
        "--given",
        "PadreA",
        "--paterno",
        "Salazar",
        "--birth-year",
        "1890",
        "--death-year",
        "1960",
      ]);
      await runJson([
        "person",
        "add",
        "--dir",
        dir,
        "--given",
        "PadreB",
        "--paterno",
        "Salazar",
        "--birth-year",
        "1888",
        "--death-year",
        "1958",
      ]);

      await runJson([
        "source",
        "add",
        "--dir",
        dir,
        "--title",
        "Img",
        "--kind",
        "imagen",
        "--informant",
        "Parroco",
        "--act",
        "Bautismo 1920",
        "--folio",
        "F1",
        "--file",
        imgPath,
        "--quote",
        "Hija de PadreA",
      ]);
      await runJson([
        "source",
        "add",
        "--dir",
        dir,
        "--title",
        "Oral",
        "--kind",
        "oral",
        "--informant",
        "Tia",
        "--act",
        "Entrevista 2026",
      ]);

      await runJson([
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
        "--control-summary",
        "ok",
        "--control-status",
        "ok",
      ]);
      await runJson([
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
      ]);
      const g4 = await runJson([
        "verify",
        "record",
        "--dir",
        dir,
        "--child",
        "P-001",
        "--parent",
        "P-002",
        "--source",
        "S-001",
        "--author-model",
        "google/gemini-4-neon",
        "--reader-model",
        "anthropic/claude-opus-5.6",
        "--reading",
        "Hija de PadreA",
        "--verdict",
        "agrees",
      ]);
      expect((g4.body.data as { edge: { grade: string } }).edge.grade).toBe("G4");

      // Adding competing biological father P-003 automatically demotes E-001 back to G3!
      await runJson([
        "edge",
        "add",
        "--dir",
        dir,
        "--child",
        "P-001",
        "--parent",
        "P-003",
        "--role",
        "father",
        "--source",
        "S-002",
        "--states",
        "indirecta",
      ]);
      const listed = await runJson(["edge", "list", "--dir", dir]);
      const items = (
        listed.body.data as { items: { id: string; grade: string; openConflicts: number }[] }
      ).items;
      const e1 = items.find((x) => x.id === "E-001");
      expect(e1?.grade).toBe("G3");
      expect(e1?.openConflicts).toBe(1);

      // Resolve conflict C-1 on E-001 -> returns to G4!
      const resolved = await runJson([
        "edge",
        "resolve",
        "--dir",
        dir,
        "--edge",
        "E-001",
        "--conflict",
        "C-1",
        "--resolution",
        "PadreB descartado por acta matrimonial 1942",
      ]);
      expect(resolved.code).toBe(0);
      expect((resolved.body.data as { edge: { grade: string } }).edge.grade).toBe("G4");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test("oral sources with same --act and different informants derive distinct independenceGroup", async () => {
    const dir = mkdtempSync(join(tmpdir(), "raices-oral-ig-"));
    try {
      await runJson(["tree", "init", "--dir", dir]);
      const o1 = await runJson([
        "source",
        "add",
        "--dir",
        dir,
        "--title",
        "Entrevista tio Carlos",
        "--kind",
        "oral",
        "--informant",
        "Tio Carlos",
        "--act",
        "Entrevista inicial",
      ]);
      const o2 = await runJson([
        "source",
        "add",
        "--dir",
        dir,
        "--title",
        "Entrevista abuela Elena",
        "--kind",
        "oral",
        "--informant",
        "Abuela Elena",
        "--act",
        "Entrevista inicial",
      ]);
      const ig1 = (o1.body.data as { source: { independenceGroup: string } }).source
        .independenceGroup;
      const ig2 = (o2.body.data as { source: { independenceGroup: string } }).source
        .independenceGroup;
      expect(ig1).toBe("entrevista-inicial-tio-carlos");
      expect(ig2).toBe("entrevista-inicial-abuela-elena");
      expect(ig1).not.toBe(ig2);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test("indirecta caps indice/aviso_oficial at G1 and records explicit reason on oral indirecta", async () => {
    const dir = mkdtempSync(join(tmpdir(), "raices-indirecta-"));
    try {
      await runJson(["tree", "init", "--dir", dir]);
      await runJson([
        "person",
        "add",
        "--dir",
        dir,
        "--given",
        "Antonia",
        "--paterno",
        "Ordonez",
        "--materno",
        "Bartola",
        "--root",
      ]);
      await runJson([
        "person",
        "add",
        "--dir",
        dir,
        "--given",
        "Manuel",
        "--paterno",
        "Ordonez",
        "--materno",
        "Puchoc",
        "--birth-year",
        "1910",
        "--death-year",
        "1984",
      ]);
      await runJson([
        "source",
        "add",
        "--dir",
        dir,
        "--title",
        "Indice hermano",
        "--kind",
        "indice",
        "--informant",
        "Registro Civil",
        "--act",
        "Nacimiento hermano 1949",
      ]);
      await runJson([
        "source",
        "add",
        "--dir",
        dir,
        "--title",
        "Testimonio oral colateral",
        "--kind",
        "oral",
        "--informant",
        "Nieta",
        "--act",
        "WhatsApp 2026",
      ]);

      const idxInd = await runJson([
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
        "indirecta",
      ]);
      expect(idxInd.code).toBe(0);
      const edgeInd = (idxInd.body.data as { edge: { grade: string; gradeReasons: string[] } })
        .edge;
      expect(edgeInd.grade).toBe("G1");
      expect(edgeInd.gradeReasons.some((r) => r.includes("indirecta"))).toBe(true);

      const oralInd = await runJson([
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
        "indirecta",
      ]);
      expect(oralInd.code).toBe(0);
      const edgeOral = (oralInd.body.data as { edge: { grade: string; gradeReasons: string[] } })
        .edge;
      expect(edgeOral.grade).toBe("G1");
      expect(edgeOral.gradeReasons.some((r) => r.includes("Fuente oral S-002"))).toBe(true);

      // Upgrading S-001 to directa promotes the edge to G2
      const idxDir = await runJson([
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
      ]);
      expect((idxDir.body.data as { edge: { grade: string } }).edge.grade).toBe("G2");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test("extreme longevity (>100y) and high parental age (father >=55 / mother >=45) emit chronologyWarnings without blocking", async () => {
    const dir = mkdtempSync(join(tmpdir(), "raices-chrono-warn-"));
    try {
      await runJson(["tree", "init", "--dir", dir]);
      await runJson([
        "person",
        "add",
        "--dir",
        dir,
        "--given",
        "Manuela",
        "--paterno",
        "Puchoc",
        "--birth-year",
        "1888",
        "--birth-approx",
        "--living=false",
        "--root",
      ]);
      await runJson([
        "person",
        "add",
        "--dir",
        dir,
        "--given",
        "Maximiliano",
        "--paterno",
        "Puchoc",
        "--materno",
        "Amaya",
        "--birth-year",
        "1828",
        "--birth-approx",
        "--death-year",
        "1933",
      ]);
      await runJson([
        "person",
        "add",
        "--dir",
        dir,
        "--given",
        "Fermina",
        "--paterno",
        "Samaniego",
        "--birth-year",
        "1842",
        "--living=false",
      ]);
      await runJson([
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
        "Defuncion 1933",
      ]);

      const fatherEdge = await runJson([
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
      ]);
      expect(fatherEdge.code).toBe(0);
      expect(
        (fatherEdge.body.data as { edge: { gradeReasons: string[] } }).edge.gradeReasons.some((r) =>
          r.includes("60 años"),
        ),
      ).toBe(true);

      const motherEdge = await runJson([
        "edge",
        "add",
        "--dir",
        dir,
        "--child",
        "P-001",
        "--parent",
        "P-003",
        "--role",
        "mother",
        "--source",
        "S-001",
        "--states",
        "directa",
      ]);
      expect(motherEdge.code).toBe(0);
      expect(
        (motherEdge.body.data as { edge: { gradeReasons: string[] } }).edge.gradeReasons.some((r) =>
          r.includes("46 años"),
        ),
      ).toBe(true);

      const audit = await runJson(["tree", "audit", "--dir", dir]);
      expect(audit.code).toBe(0);
      const report = audit.body.data as {
        passed: boolean;
        chronologyErrors: string[];
        chronologyWarnings: string[];
      };
      expect(report.passed).toBe(true);
      expect(report.chronologyErrors.length).toBe(0);
      expect(report.chronologyWarnings.some((w) => w.includes("Longevidad extrema"))).toBe(true);
      expect(report.chronologyWarnings.some((w) => w.includes("60 años"))).toBe(true);
      expect(report.chronologyWarnings.some((w) => w.includes("46 años"))).toBe(true);

      const strictAudit = await runJson(["tree", "audit", "--dir", dir, "--strict"]);
      expect(strictAudit.code).toBe(2);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
