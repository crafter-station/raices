import { describe, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const CLI_DIST = resolve(import.meta.dir, "..", "dist", "cli.js");
const DEMO_DIR = resolve(import.meta.dir, "..", "examples", "familia-demo");

function runNodeCli(args: string[], envExtra: Record<string, string> = {}) {
  return spawnSync("node", [CLI_DIST, ...args], {
    encoding: "utf8",
    env: { ...process.env, ...envExtra },
  });
}

describe("compiled Node artifact (dist/cli.js) end-to-end", () => {
  test("runs under plain node with auto-JSON in piped stdout, --json before positional, and zero ANSI", () => {
    expect(existsSync(CLI_DIST)).toBe(true);
    const res = runNodeCli(["--json", "tree", "audit", "--dir", DEMO_DIR]);
    expect(res.status).toBe(0);
    // eslint-disable-next-line no-control-regex -- verify zero ANSI in piped stdout
    expect(/\x1b\[/.test(res.stdout)).toBe(false);
    const body = JSON.parse(res.stdout);
    expect(body.ok).toBe(true);
    expect(body.data.passed).toBe(true);
    expect(body.data.weakestLink.edgeId).toBe("E-001");
    expect(body.data.weakestLink.ancestorsBehind).toBe(3);
  });

  test("human mode with NO_COLOR renders clean ASCII tree and zero ANSI", () => {
    const res = runNodeCli(["tree", "status", "--dir", DEMO_DIR], { NO_JSON: "1", NO_COLOR: "1" });
    expect(res.status).toBe(0);
    // eslint-disable-next-line no-control-regex -- verify NO_COLOR strips ANSI
    expect(/\x1b\[/.test(res.stdout)).toBe(false);
    expect(res.stdout).toContain("Familia Valdivia Mendoza");
    expect(res.stdout).toContain("P-001");
    expect(res.stdout).toContain("Siguientes pasos:");
  });

  test("exports GEDCOM 7.0, Found JSON and static HTML on temp copy with zero living leaks", () => {
    const tmp = mkdtempSync(join(tmpdir(), "raices-e2e-export-"));
    const demoCopy = join(tmp, "demo");
    cpSync(DEMO_DIR, demoCopy, { recursive: true });
    try {
      for (const [fmt, file] of [
        ["gedcom7", "out.ged"],
        ["found", "out.found.json"],
        ["html", "out.html"],
      ] as const) {
        const out = join(tmp, file);
        const res = runNodeCli([
          "tree",
          "export",
          "--dir",
          demoCopy,
          "--format",
          fmt,
          "--out",
          out,
        ]);
        expect(res.status).toBe(0);
        const text = readFileSync(out, "utf8");
        expect(text.includes("Camila")).toBe(false);
        expect(text.includes("Ernesto")).toBe(false);
        expect(text.includes("ernesto-valdivia")).toBe(false);
        expect(text.includes("Aurelio")).toBe(true);
        if (fmt === "found") {
          const parsed = JSON.parse(text);
          const livingQ = parsed.openQuestions.find(
            (q: { personId: string }) => q.personId === "P-001",
          );
          expect(livingQ.placeHint).toBeUndefined();
          expect(livingQ.yearHint).toBeUndefined();
        }
        if (fmt === "gedcom7") {
          expect(text).toMatch(/1 DATE \d{1,2} [A-Z]{3} \d{4}/);
        }
      }
      expect(existsSync(join(DEMO_DIR, "audit"))).toBe(false);
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });

  test("handles broken stdout pipe (EPIPE) cleanly without Node stack trace", () => {
    const res = spawnSync("sh", ["-c", `node "${CLI_DIST}" schema --json | head -n 1`], {
      encoding: "utf8",
    });
    expect(res.status).toBe(0);
    expect(res.stderr).not.toContain("EPIPE");
    expect(res.stderr).not.toContain("Unhandled 'error' event");
  });
});
