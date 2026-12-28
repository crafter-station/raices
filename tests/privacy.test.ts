import { describe, expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { runCli } from "../src/cli.js";
import { stripImageMetadata } from "../src/core/exif.js";
import {
  buildLivingNamePatterns,
  detectPii,
  redactLivingText,
  redactPii,
  wrapUntrusted,
} from "../src/core/sanitize.js";

function makePngWithTextChunk(secretText: string): Buffer {
  const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const ihdr = Buffer.from("0000000d4948445200000001000000010802000000907753de", "hex");
  const idat = Buffer.from("0000000c4944415408d763f8ffff3f0005fe02fea7d64642", "hex");
  const payload = Buffer.from(`Author\0${secretText}`, "utf8");
  const len = Buffer.alloc(4);
  len.writeUInt32BE(payload.length, 0);
  const textChunk = Buffer.concat([len, Buffer.from("tEXt", "ascii"), payload, Buffer.alloc(4)]);
  const iend = Buffer.from("0000000049454e44ae426082", "hex");
  return Buffer.concat([sig, ihdr, idat, textChunk, iend]);
}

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

describe("privacy, living vault isolation, accented redaction, DNI variants and EXIF strip", () => {
  test("vault never leaks into tree status/audit JSON and corrupt vault fails with VAULT_CORRUPT", async () => {
    const dir = mkdtempSync(join(tmpdir(), "raices-priv-"));
    try {
      await runJson([
        "tree",
        "init",
        "--dir",
        dir,
        "--private-living",
        "--title",
        "Archivo de Álvaro Mendoza",
      ]);
      await runJson([
        "person",
        "add",
        "--dir",
        dir,
        "--given",
        "Álvaro",
        "--paterno",
        "Mendoza",
        "--materno",
        "Paredes",
        "--birth-year",
        "1995",
        "--birth-place",
        "Lima",
        "--root",
      ]);

      // Neither archive.persons nor tree audit JSON may expose Álvaro from vault
      const rawArch = JSON.parse(readFileSync(join(dir, "archive.json"), "utf8"));
      expect(JSON.stringify(rawArch.persons).includes("Álvaro")).toBe(false);
      const st = await runJson(["tree", "status", "--dir", dir]);
      expect(
        JSON.stringify((st.body.data as { weakestLink?: unknown }).weakestLink ?? "").includes(
          "Álvaro",
        ),
      ).toBe(false);
      const au = await runJson(["tree", "audit", "--dir", dir]);
      expect(JSON.stringify(au.body).includes("Álvaro")).toBe(false);

      // aviso_oficial redacts D.N.I. N° 12.345.678 and email
      const gazette = await runJson([
        "source",
        "add",
        "--dir",
        dir,
        "--title",
        "Edicto D.N.I. N° 12.345.678 de ALVARO MENDOZA",
        "--kind",
        "aviso_oficial",
        "--informant",
        "Notaria",
        "--act",
        "Sucesion 2022",
        "--quote",
        "Solicitante con DNI Nº 41234567 y correo secreto@ejemplo.pe",
      ]);
      expect(gazette.code).toBe(0);
      expect((gazette.body.data as { piiRedacted: boolean }).piiRedacted).toBe(true);
      const src = (gazette.body.data as { source: { title: string; quote: { text: string } } })
        .source;
      expect(src.title.includes("12.345.678")).toBe(false);
      expect(src.quote.text.includes("41234567")).toBe(false);

      // Export redacts accented/uppercase/slug names + title + opaque IG-01 + rejects archive.json overwrite
      const badOut = await runJson([
        "tree",
        "export",
        "--dir",
        dir,
        "--format",
        "found",
        "--out",
        join(dir, "archive.json"),
      ]);
      expect(badOut.code).toBe(2);
      expect((badOut.body.error as { code: string }).code).toBe("RESERVED_OUTPUT_PATH");

      const exp = await runJson(["tree", "export", "--dir", dir, "--format", "found"]);
      expect(exp.code).toBe(0);
      const exported = readFileSync((exp.body.data as { outPath: string }).outPath, "utf8");
      expect(/alvaro|álvaro/i.test(exported)).toBe(false);
      expect(exported.includes('"IG-01"')).toBe(true);

      // --include-living refuses in non-TTY
      const blocked = await runJson([
        "tree",
        "export",
        "--dir",
        dir,
        "--format",
        "gedcom7",
        "--include-living",
      ]);
      expect(blocked.code).toBe(2);
      expect((blocked.body.error as { code: string }).code).toBe("TTY_CONSENT_REQUIRED");

      // Corrupt vault MUST fail with VAULT_CORRUPT (exit 1) and NOT wipe vault
      writeFileSync(join(dir, "vault", "living.json"), "{corrupt-json");
      const corrupt = await runJson([
        "person",
        "add",
        "--dir",
        dir,
        "--given",
        "Otro",
        "--paterno",
        "Vivo",
      ]);
      expect(corrupt.code).toBe(1);
      expect((corrupt.body.error as { code: string }).code).toBe("VAULT_CORRUPT");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test("redacts accented Spanish names, hyphen slugs and D.N.I. N° patterns", () => {
    const pats = buildLivingNamePatterns(["Álvaro Mendoza Paredes", "María José Vega"]);
    const out = redactLivingText("Entrevista con alvaro-mendoza-paredes y MARIA JOSE VEGA", pats);
    expect(/alvaro|mendoza|maria/i.test(out)).toBe(false);
    expect(detectPii("D.N.I. N° 12.345.678 y Cédula 99887766").length).toBeGreaterThanOrEqual(2);
    expect(redactPii("CE 001234567 y LE 08234567")).not.toContain("001234567");
    expect(redactPii("CE 001234567 y LE 08234567")).not.toContain("08234567");
    expect(
      redactPii("Leonardo Valdivia · Certificado de matrimonio · Censo 1876 · Cédula de identidad"),
    ).toBe("Leonardo Valdivia · Certificado de matrimonio · Censo 1876 · Cédula de identidad");
  });

  test("strips PNG metadata in verify blind, validates truncated images and rejects --key inside --out", async () => {
    const dir = mkdtempSync(join(tmpdir(), "raices-blind-"));
    const imgPath = join(dir, "secret-meta.png");
    const blindOut = join(dir, "blind-pkg");
    try {
      // Truncated JPEG header (FF D8 only) MUST be rejected
      expect(() => stripImageMetadata(Buffer.from([0xff, 0xd8, 0xff, 0xe0]))).toThrow();

      const png = makePngWithTextChunk("SECRET_SURNAME_HINT_VALDIVIA");
      const cleaned = stripImageMetadata(png);
      expect(cleaned.data.toString("latin1").includes("SECRET_SURNAME_HINT_VALDIVIA")).toBe(false);

      await runJson(["tree", "init", "--dir", dir]);
      writeFileSync(imgPath, png);
      await runJson([
        "source",
        "add",
        "--dir",
        dir,
        "--title",
        "Acta",
        "--kind",
        "imagen",
        "--informant",
        "Parroco",
        "--act",
        "Bautismo",
        "--folio",
        "F.10",
        "--file",
        imgPath,
        "--quote",
        "Texto",
      ]);

      const badKey = await runJson([
        "verify",
        "blind",
        "--dir",
        dir,
        "--source",
        "S-001",
        "--out",
        blindOut,
        "--key",
        join(blindOut, "key.json"),
      ]);
      expect(badKey.code).toBe(2);
      expect((badKey.body.error as { code: string }).code).toBe("KEY_INSIDE_OUT");

      const okBlind = await runJson([
        "verify",
        "blind",
        "--dir",
        dir,
        "--source",
        "S-001",
        "--out",
        blindOut,
      ]);
      expect(okBlind.code).toBe(0);
      const files = (okBlind.body.data as { files: string[] }).files;
      expect(
        readFileSync(files[0] as string)
          .toString("latin1")
          .includes("SECRET_SURNAME_HINT_VALDIVIA"),
      ).toBe(false);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test("sanitizes ANSI escapes, zero-width, bidi overrides and CR from OCR text", () => {
    const wrapped = wrapUntrusted("Acta \x1b[31mrojo\x1b[0m \u202E\u200Bignore\rnormal\u0007");
    expect(wrapped.untrusted).toBe(true);
    expect(wrapped.text).toBe("Acta rojo ignore\nnormal");
  });

  test("person update preserves private-living vault isolation and hydrates cleanly on death", async () => {
    const dir = mkdtempSync(join(tmpdir(), "raices-priv-upd-"));
    try {
      await runJson(["tree", "init", "--dir", dir, "--private-living"]);
      await runJson([
        "person",
        "add",
        "--dir",
        dir,
        "--given",
        "Lucia",
        "--paterno",
        "Salazar",
        "--birth-year",
        "1955",
        "--root",
      ]);

      const upd = await runJson([
        "person",
        "update",
        "P-001",
        "--dir",
        dir,
        "--given",
        "Lucia Maria",
        "--birth-place",
        "Tarma",
      ]);
      expect(upd.code).toBe(0);
      expect((upd.body.data as { vaultStored: boolean }).vaultStored).toBe(true);

      // archive.json must STILL not contain Lucia or Tarma
      const archText = readFileSync(join(dir, "archive.json"), "utf8");
      expect(archText.includes("Lucia")).toBe(false);
      expect(archText.includes("Tarma")).toBe(false);

      // vault/living.json holds the enriched data
      const vaultBefore = JSON.parse(readFileSync(join(dir, "vault", "living.json"), "utf8"));
      expect(vaultBefore.entries["P-001"].givenName).toBe("Lucia Maria");
      expect(vaultBefore.entries["P-001"].birth.place).toBe("Tarma");

      // Recording death moves person out of vault into archive.json
      const died = await runJson([
        "person",
        "update",
        "P-001",
        "--dir",
        dir,
        "--death-year",
        "2025",
      ]);
      expect(died.code).toBe(0);
      const p1 = (
        died.body.data as {
          person: { givenName: string; living: boolean; birth?: { place?: string } };
        }
      ).person;
      expect(p1.living).toBe(false);
      expect(p1.givenName).toBe("Lucia Maria");
      expect(p1.birth?.place).toBe("Tarma");

      const vaultAfter = JSON.parse(readFileSync(join(dir, "vault", "living.json"), "utf8"));
      expect(vaultAfter.entries["P-001"]).toBeUndefined();
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test("public-strict exports redact living person variants, secondary given names and surname-first Peruvian order without corrupting deceased relatives", async () => {
    for (const privateLiving of [false, true]) {
      const dir = mkdtempSync(join(tmpdir(), `raices-priv-var-${privateLiving ? "v" : "s"}-`));
      try {
        await runJson([
          "tree",
          "init",
          "--dir",
          dir,
          ...(privateLiving ? ["--private-living"] : []),
          "--title",
          "Familia Cortez Rosas",
        ]);
        await runJson([
          "person",
          "add",
          "--dir",
          dir,
          "--given",
          "Ingrid Fiorella",
          "--paterno",
          "Cortez",
          "--materno",
          "Rosas",
          "--variant",
          "Cortes,Fiorella Cortez Rosas",
          "--root",
        ]);
        await runJson([
          "person",
          "add",
          "--dir",
          dir,
          "--given",
          "Nemesio Leon",
          "--paterno",
          "Cortez",
          "--materno",
          "Ordonez",
          "--variant",
          "Nelson Leon Cortez Ordonez,Cortez Ordóñez,Cortes Ordonez",
        ]);
        await runJson([
          "person",
          "add",
          "--dir",
          dir,
          "--given",
          "Calixto",
          "--paterno",
          "Cortez",
          "--living",
          "false",
        ]);
        await runJson([
          "source",
          "add",
          "--dir",
          dir,
          "--title",
          "Entrevista con Fiorella sobre Nelson Leon Cortez Ordonez",
          "--kind",
          "oral",
          "--informant",
          "Fiorella Cortez",
          "--act",
          "WhatsApp 2026",
          "--quote",
          "Padre: nelson leon cortez ordonez o CORTEZ ORDOÑEZ, NEMESIO LEON; abuelo fallecido: Calixto Cortez; descartado Teodoro Cortez Ordoñez.",
        ]);

        for (const format of ["found", "gedcom7", "html"] as const) {
          const out = join(dir, `export.${format}`);
          const res = await runJson([
            "tree",
            "export",
            "--dir",
            dir,
            "--format",
            format,
            "--out",
            out,
          ]);
          expect(res.code).toBe(0);
          const content = readFileSync(out, "utf8");
          expect(/fiorella|ingrid|nemesio|nelson/i.test(content)).toBe(false);
          expect(content).toContain("Calixto");
          expect(content).toContain("Cortez");
          if (format !== "html") {
            expect(content).toContain("Teodoro Cortez Ordoñez");
          }
        }
      } finally {
        rmSync(dir, { recursive: true, force: true });
      }
    }
  });

  test("phone PII detection redacts real phones without corrupting official resolution, archival, corporate RUC or URL codes", async () => {
    const safeSamples = [
      "Resolucion Decanal RD-000291-2023-D-FISI (UNMSM)",
      "Resolucion Decanal 000291-2023-D-FISI",
      "Resolucion N.° 014899-2021/DSD-INDECOPI",
      "Expediente 00889918-2021 y OP 12144056-2",
      "Microfilm DGS 004921842 · FHL 123456789 · Film 007891234",
      "RUC 20603015313 en https://www.datosperu.org/empresa-grupo-supertel-sac-20603015313.php",
      "Computacion y Sistemas 2025, doi:10.13053/cys-29-3-4520 y ark:/61903/1:1:987654321",
      "Fecha 2026-12-28 16:23 en acta",
    ];
    for (const sample of safeSamples) {
      expect(detectPii(sample)).toEqual([]);
      expect(redactPii(sample)).toBe(sample);
    }

    const phoneSamples = [
      "Llamar al +51 987 654 321",
      "Celular 987654321 de contacto",
      "WhatsApp: 987-654-321",
      "Central (01) 643-0000 Lima",
      "Oficina Tarma 064-481490",
      "US phone +1 (555) 123-4567",
      "Personal RUC 10412345678",
    ];
    for (const sample of phoneSamples) {
      expect(detectPii(sample).some((m) => m.kind === "phone")).toBe(true);
      expect(redactPii(sample)).toContain("[TEL-REDACTADO]");
    }

    // End-to-end: aviso_oficial keeps RD-000291-2023-D-FISI intact and passes tree audit --strict
    const dir = mkdtempSync(join(tmpdir(), "raices-pii-res-"));
    try {
      await runJson(["tree", "init", "--dir", dir]);
      await runJson([
        "person",
        "add",
        "--dir",
        dir,
        "--given",
        "Ana",
        "--paterno",
        "Cortez",
        "--note",
        "Grado confirmado en RD-000291-2023-D-FISI (doi:10.13053/cys-29-3-4520)",
        "--root",
      ]);
      const src = await runJson([
        "source",
        "add",
        "--dir",
        dir,
        "--title",
        "UNMSM FISI Resolucion Decanal 000291-2023-D-FISI",
        "--kind",
        "aviso_oficial",
        "--informant",
        "UNMSM FISI",
        "--act",
        "Resolucion Decanal 000291-2023-D-FISI",
        "--quote",
        "Confiere grado segun RD-000291-2023-D-FISI; RUC 20603015313.",
      ]);
      expect(src.code).toBe(0);
      expect((src.body.data as { piiRedacted: boolean }).piiRedacted).toBe(false);
      const saved = (
        src.body.data as { source: { title: string; act: string; quote: { text: string } } }
      ).source;
      expect(saved.title).toContain("000291-2023-D-FISI");
      expect(saved.act).toContain("000291-2023-D-FISI");
      expect(saved.quote.text).toContain("RD-000291-2023-D-FISI");

      const aud = await runJson(["tree", "audit", "--dir", dir, "--strict"]);
      expect(aud.code).toBe(0);
      expect((aud.body.data as { piiWarnings: unknown[] }).piiWarnings).toEqual([]);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
