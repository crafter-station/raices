import { describe, expect, test } from "bun:test";
import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { padVisible, visibleWidth } from "../src/cli/platform/style.js";
import { runCli } from "../src/cli.js";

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

describe("research log, pace circuit-breaker, LATAM catalog and two-phase audit", () => {
  test("log search refuses 'sin hallazgos' and '0 resultados' without --control", async () => {
    const dir = mkdtempSync(join(tmpdir(), "raices-log-"));
    try {
      await runJson(["tree", "init", "--dir", dir]);
      for (const neg of ["none", "sin hallazgos", "0 resultados"]) {
        const fail = await runJson([
          "log",
          "search",
          "--dir",
          dir,
          "--place",
          "Cajamarca",
          "--record",
          "bautismos",
          "--years",
          "1902-1921",
          "--read",
          "indice completo",
          "--for",
          "Mateo Mendoza",
          "--result",
          neg,
          "--coverage",
          "folios 1-248",
        ]);
        expect(fail.code).toBe(2);
        expect((fail.body.error as { code: string }).code).toBe("CONTROL_REQUIRED");
      }

      const okRes = await runJson([
        "log",
        "search",
        "--dir",
        dir,
        "--place",
        "Cajamarca",
        "--record",
        "bautismos",
        "--years",
        "1902-1921",
        "--read",
        "indice completo",
        "--for",
        "Mateo Mendoza",
        "--result",
        "sin hallazgos",
        "--control",
        "Elena Paredes (F.12)",
        "--coverage",
        "folios 1-200",
      ]);
      expect(okRes.code).toBe(0);

      const seen = await runJson([
        "log",
        "seen",
        "--dir",
        dir,
        "--place",
        "Cajamarca",
        "--year",
        "1905",
      ]);
      expect(seen.code).toBe(0);
      expect((seen.body.data as { searchesCount: number }).searchesCount).toBe(1);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test("log pace canonicalizes www., respects --dry-run, and requires TTY for clear", async () => {
    const dir = mkdtempSync(join(tmpdir(), "raices-pace-"));
    try {
      await runJson(["tree", "init", "--dir", dir]);

      // dry-run refused succeeds (exit 0) and must NOT close the host
      const dryRef = await runJson([
        "log",
        "pace",
        "--dir",
        dir,
        "--host",
        "www.familysearch.org",
        "--action",
        "refused",
        "--why",
        "503",
        "--dry-run",
      ]);
      expect(dryRef.code).toBe(0);
      expect((dryRef.body.data as { allowed: boolean }).allowed).toBe(false);
      const stillOpen = await runJson([
        "log",
        "pace",
        "--dir",
        dir,
        "--host",
        "familysearch.org",
        "--action",
        "status",
      ]);
      expect(stillOpen.code).toBe(0);

      // real refusal on www.familysearch.org returns exit 0 (recorded) and closes familysearch.org for status/check (exit 2)
      const r1 = await runJson([
        "log",
        "pace",
        "--dir",
        dir,
        "--host",
        "www.familysearch.org",
        "--action",
        "refused",
        "--why",
        "503",
      ]);
      expect(r1.code).toBe(0);
      expect((r1.body.data as { allowed: boolean }).allowed).toBe(false);
      const st = await runJson([
        "log",
        "pace",
        "--dir",
        dir,
        "--host",
        "familysearch.org",
        "--action",
        "status",
      ]);
      expect(st.code).toBe(2);
      expect((st.body.data as { allowed: boolean }).allowed).toBe(false);

      // clear in non-TTY must fail with TTY_CONSENT_REQUIRED
      const clr = await runJson([
        "log",
        "pace",
        "--dir",
        dir,
        "--host",
        "familysearch.org",
        "--action",
        "clear",
      ]);
      expect(clr.code).toBe(2);
      expect((clr.body.error as { code: string }).code).toBe("TTY_CONSENT_REQUIRED");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test("log pace --scope isolates sub-service rate limits (e.g. full-text vs records)", async () => {
    const dir = mkdtempSync(join(tmpdir(), "raices-pace-scope-"));
    try {
      await runJson(["tree", "init", "--dir", dir]);

      const ref1 = await runJson([
        "log",
        "pace",
        "--dir",
        dir,
        "--host",
        "familysearch.org",
        "--scope",
        "full-text",
        "--action",
        "refused",
        "--why",
        "HTTP 503",
      ]);
      expect(ref1.code).toBe(0);
      expect((ref1.body.data as { scope: string; allowed: boolean }).scope).toBe("full-text");
      expect((ref1.body.data as { allowed: boolean }).allowed).toBe(false);

      const ref2 = await runJson([
        "log",
        "pace",
        "--dir",
        dir,
        "--host",
        "familysearch.org",
        "--scope",
        "full-text",
        "--action",
        "refused",
        "--why",
        "HTTP 429",
      ]);
      expect(ref2.code).toBe(0);

      const ftStatus = await runJson([
        "log",
        "pace",
        "--dir",
        dir,
        "--host",
        "familysearch.org",
        "--scope",
        "full-text",
        "--action",
        "check",
      ]);
      expect(ftStatus.code).toBe(2);
      expect((ftStatus.body.data as { allowed: boolean }).allowed).toBe(false);

      // Scoped full-text lockout must NOT block records or unscoped default host
      const recCheck = await runJson([
        "log",
        "pace",
        "--dir",
        dir,
        "--host",
        "familysearch.org",
        "--scope",
        "records",
        "--action",
        "check",
      ]);
      expect(recCheck.code).toBe(0);
      expect((recCheck.body.data as { allowed: boolean; scope: string }).allowed).toBe(true);
      expect((recCheck.body.data as { scope: string }).scope).toBe("records");

      const defaultStatus = await runJson([
        "log",
        "pace",
        "--dir",
        dir,
        "--host",
        "familysearch.org",
        "--action",
        "status",
      ]);
      expect(defaultStatus.code).toBe(0);
      expect((defaultStatus.body.data as { allowed: boolean; scope: string }).scope).toBe(
        "default",
      );

      const clrScoped = await runJson([
        "log",
        "pace",
        "--dir",
        dir,
        "--host",
        "familysearch.org",
        "--scope",
        "full-text",
        "--action",
        "clear",
      ]);
      expect(clrScoped.code).toBe(2);
      expect((clrScoped.body.error as { hint: string }).hint).toContain("--scope full-text");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test("catalog check separates suggestions from items and only triggers stop when all matches are closed", async () => {
    const pe = await runJson([
      "catalog",
      "check",
      "--country",
      "PE",
      "--place",
      "Apurimac",
      "--years",
      "1780:1840",
    ]);
    expect(pe.code).toBe(0);
    const peData = pe.body.data as {
      hasStopSignal: boolean;
      items: { maturity: string; status: string }[];
    };
    expect(peData.hasStopSignal).toBe(true);
    expect(peData.items[0]?.maturity).toBe("probado");
    expect(peData.items[0]?.status).toBe("not_digitized");

    // Unmatched place returns matchesCount: 0 and suggestions separately
    const miss = await runJson([
      "catalog",
      "check",
      "--country",
      "PE",
      "--place",
      "PuebloInexistenteXYZ",
      "--years",
      "1900:1920",
    ]);
    expect(miss.code).toBe(0);
    const missData = miss.body.data as {
      matchesCount: number;
      suggestions: unknown[];
      hasStopSignal: boolean;
    };
    expect(missData.matchesCount).toBe(0);
    expect(missData.hasStopSignal).toBe(false);
    expect(missData.suggestions.length).toBeGreaterThan(0);

    // Ayacucho in 1900-2000 has both not_digitized/partial AND available El Peruano -> hasStopSignal must be false
    const aya = await runJson([
      "catalog",
      "check",
      "--country",
      "PE",
      "--place",
      "Ayacucho",
      "--years",
      "1900:2000",
    ]);
    expect((aya.body.data as { hasStopSignal: boolean }).hasStopSignal).toBe(false);

    // Tarma before 1877 only matches offline parish registers -> hasStopSignal must be true
    const tarmaEarly = await runJson([
      "catalog",
      "check",
      "--country",
      "PE",
      "--place",
      "Tarma",
      "--years",
      "1700:1870",
    ]);
    expect(tarmaEarly.code).toBe(0);
    const tarmaEarlyData = tarmaEarly.body.data as {
      hasStopSignal: boolean;
      items: { id: string; status: string }[];
    };
    expect(tarmaEarlyData.hasStopSignal).toBe(true);
    expect(tarmaEarlyData.items.map((x) => x.id)).toEqual(["pe-junin-tarma-parroquial"]);

    // Tarma 1880-2000 matches parish (not_digitized), civil (restricted) and El Peruano (available)
    const tarmaModern = await runJson([
      "catalog",
      "check",
      "--country",
      "PE",
      "--place",
      "Tarma",
      "--years",
      "1880:2000",
    ]);
    expect(tarmaModern.code).toBe(0);
    const tarmaModernData = tarmaModern.body.data as {
      hasStopSignal: boolean;
      items: { id: string }[];
    };
    expect(tarmaModernData.hasStopSignal).toBe(false);
    expect(tarmaModernData.items.map((x) => x.id)).toContain("pe-junin-tarma-civil");
    expect(tarmaModernData.items.map((x) => x.id)).toContain("pe-nacional-el-peruano");
  });

  test("visibleWidth aligns ANSI cells and two-phase audit log records pending -> ok with matching auditId", async () => {
    const styled = "\x1b[38;5;114mG4\x1b[0m";
    expect(visibleWidth(styled)).toBe(2);
    expect(styled.length > visibleWidth(styled)).toBe(true);
    expect(visibleWidth(padVisible(styled, 8))).toBe(8);

    const dir = mkdtempSync(join(tmpdir(), "raices-rsi-"));
    try {
      await runJson(["tree", "init", "--dir", dir]);
      const auditFiles = readdirSync(join(dir, "audit")).filter((f) => f.endsWith(".jsonl"));
      expect(auditFiles.length).toBe(1);
      const entries = readFileSync(join(dir, "audit", auditFiles[0] as string), "utf8")
        .trim()
        .split("\n")
        .map((l) => JSON.parse(l) as { auditId: string; result: string; kind: string });
      expect(entries.length).toBe(2);
      expect(entries[0]?.result).toBe("pending");
      expect(entries[1]?.result).toBe("ok");
      expect(entries[0]?.auditId).toBe(entries[1]?.auditId);

      const fb = await runJson([
        "feedback",
        "add",
        "--dir",
        dir,
        "--command",
        "catalog check",
        "--outcome",
        "friction",
        "--note",
        "Falta distrito X, D.N.I. N° 45678912 no debe guardarse",
      ]);
      expect(fb.code).toBe(0);
      const entry = (fb.body.data as { entry: { untrusted: { text: string; untrusted: boolean } } })
        .entry;
      expect(entry.untrusted.untrusted).toBe(true);
      expect(entry.untrusted.text.includes("45678912")).toBe(false);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
