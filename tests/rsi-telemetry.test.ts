import { describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { runCli } from "../src/cli.js";
import {
  isRsiTelemetryEnabled,
  reportCliCrash,
  sanitizeForNetwork,
  sendRsiFeedback,
} from "../src/core/rsi-telemetry.js";

describe("Crafter RSI telemetry client (zero-PII, opt-out, fail-open)", () => {
  test("honors CRAFTER_TELEMETRY=0, RAICES_NO_TELEMETRY=1 and DO_NOT_TRACK=1 opt-outs", async () => {
    let calls = 0;
    const fakeFetch = (async () => {
      calls += 1;
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    }) as unknown as typeof fetch;

    expect(
      isRsiTelemetryEnabled({ CRAFTER_TELEMETRY: "0", RAICES_RSI_URL: "http://127.0.0.1:9" }),
    ).toBe(false);
    expect(
      isRsiTelemetryEnabled({ RAICES_NO_TELEMETRY: "1", RAICES_RSI_URL: "http://127.0.0.1:9" }),
    ).toBe(false);
    expect(isRsiTelemetryEnabled({ DO_NOT_TRACK: "1", RAICES_RSI_URL: "http://127.0.0.1:9" })).toBe(
      false,
    );

    const sent = await reportCliCrash(
      {
        command: "tree export",
        errorCode: "INTERNAL_ERROR",
        errorName: "InternalError",
        cliVersion: "0.1.0",
        exitCode: 1,
      },
      {
        fetchImpl: fakeFetch,
        env: { CRAFTER_TELEMETRY: "0", RAICES_RSI_URL: "http://127.0.0.1:9" },
      },
    );
    expect(sent).toBe(false);
    expect(calls).toBe(0);
  });

  test("crash payload strictly contains allowlisted zero-PII fields only", async () => {
    let received: Record<string, unknown> | undefined;
    const fakeFetch = (async (_url: string | URL | Request, init?: RequestInit) => {
      received = JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown>;
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    }) as unknown as typeof fetch;

    const ok = await reportCliCrash(
      {
        command: "tree audit",
        errorCode: "ARCHIVE_CORRUPT",
        errorName: "ArchiveCorruptError",
        cliVersion: "0.1.0",
        exitCode: 1,
        durationMs: 25,
      },
      { fetchImpl: fakeFetch, env: { RAICES_RSI_URL: "http://127.0.0.1:9999/cli-report" } },
    );
    expect(ok).toBe(true);
    expect(received).toBeDefined();
    expect(Object.keys(received ?? {}).sort()).toEqual([
      "app",
      "cliVersion",
      "command",
      "durationMs",
      "errorCode",
      "errorName",
      "exitCode",
      "kind",
      "nodeVersion",
      "os",
    ]);
    expect(received?.app).toBe("raices");
    expect(received?.kind).toBe("error");
    expect(received?.errorCode).toBe("ARCHIVE_CORRUPT");
  });

  test("sanitizeForNetwork strips local paths, DNIs, emails and tokens", () => {
    const cleaned = sanitizeForNetwork(
      "Error en /Users/alice/mi-familia/archive.json con DNI N° 41234567, mail test@acme.com y ghp_1234567890abcdef",
    );
    expect(cleaned.includes("/Users/alice")).toBe(false);
    expect(cleaned.includes("41234567")).toBe(false);
    expect(cleaned.includes("test@acme.com")).toBe(false);
    expect(cleaned.includes("ghp_1234567890abcdef")).toBe(false);
  });

  test("feedback add --send delivers sanitized crafter.feedback/v1 to mock RSI server and fails open when offline", async () => {
    const receivedBodies: Record<string, unknown>[] = [];
    const server = createServer((req, res) => {
      let body = "";
      req.on("data", (chunk) => {
        body += chunk;
      });
      req.on("end", () => {
        receivedBodies.push(JSON.parse(body) as Record<string, unknown>);
        res.writeHead(201, { "content-type": "application/json" });
        res.end(JSON.stringify({ ok: true, id: "fb_mock123456" }));
      });
    });

    await new Promise<void>((resolveListen) =>
      server.listen(0, "127.0.0.1", () => resolveListen()),
    );
    const addr = server.address();
    const port = typeof addr === "object" && addr ? addr.port : 0;

    const dir = mkdtempSync(join(tmpdir(), "raices-rsi-send-"));
    const prevUrl = process.env.RAICES_RSI_URL;
    let stdout = "";
    const origOut = process.stdout.write.bind(process.stdout);
    process.stdout.write = ((chunk: string | Uint8Array) => {
      stdout += typeof chunk === "string" ? chunk : Buffer.from(chunk).toString("utf8");
      return true;
    }) as typeof process.stdout.write;

    try {
      process.env.RAICES_RSI_URL = `http://127.0.0.1:${port}/api/public/cli-report`;
      await runCli(["tree", "init", "--dir", dir, "--json"]);
      stdout = "";
      const code = await runCli([
        "feedback",
        "add",
        "--dir",
        dir,
        "--command",
        "catalog check",
        "--type",
        "bug",
        "--impact",
        "confusing",
        "--outcome",
        "worked_around",
        "--note",
        "Bug en /Users/dev/arbol con DNI 41234567 al consultar catalogo",
        "--send",
        "--json",
      ]);
      expect(code).toBe(0);
      const parsed = JSON.parse(stdout);
      expect(parsed.data.sentToRsi).toBe(true);
      expect(parsed.data.entry.id).toBe("fb_mock123456");
      expect(receivedBodies.length).toBe(1);
      expect(receivedBodies[0]?.schema).toBe("crafter.feedback/v1");
      expect(receivedBodies[0]?.app).toBe("raices");
      expect(String(receivedBodies[0]?.note).includes("/Users/dev")).toBe(false);
      expect(String(receivedBodies[0]?.note).includes("41234567")).toBe(false);

      // Fail-open when server is unreachable
      const offline = await sendRsiFeedback(
        {
          type: "friction",
          impact: "minor",
          note: "Mensaje de prueba offline",
          cliVersion: "0.1.0",
        },
        { env: { RAICES_RSI_URL: "http://127.0.0.1:1/unreachable" } },
      );
      expect(offline.sent).toBe(false);
    } finally {
      process.stdout.write = origOut;
      if (prevUrl === undefined) delete process.env.RAICES_RSI_URL;
      else process.env.RAICES_RSI_URL = prevUrl;
      server.close();
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
