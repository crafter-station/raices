import { redactPii } from "./sanitize.js";

export const DEFAULT_RSI_REPORT_URL = "https://rsi.crafter.run/api/public/cli-report";

const LOCAL_PATH_RX = /(?:[A-Za-z]:\\|\/(?:Users|home|root|var|tmp|private)\/)[^\s"'`]*/g;
const SECRET_TOKEN_RX =
  /\b(?:sk_live_|sk_test_|rk_live_|rk_test_|sk-|ghp_|gho_|ghu_|ghs_|ghr_|github_pat_|xox[bpar]-|re_|AIza)[A-Za-z0-9_-]{8,}\b/g;
const BEARER_RX = /\b(?:Bearer|Basic)\s+[A-Za-z0-9._~+/=-]{8,}/gi;
const JWT_RX = /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/g;

function isTruthy(val: string | undefined): boolean {
  if (!val) return false;
  const low = val.trim().toLowerCase();
  return low === "1" || low === "true" || low === "yes";
}

function isFalsy(val: string | undefined): boolean {
  if (!val) return false;
  const low = val.trim().toLowerCase();
  return low === "0" || low === "false" || low === "no";
}

export function resolveRsiEndpoint(env: NodeJS.ProcessEnv = process.env): string {
  const custom = env.RAICES_RSI_URL?.trim();
  if (custom) return custom;
  return DEFAULT_RSI_REPORT_URL;
}

export function isRsiTelemetryEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  if (isFalsy(env.CRAFTER_TELEMETRY)) return false;
  if (isTruthy(env.RAICES_NO_TELEMETRY)) return false;
  if (isTruthy(env.DO_NOT_TRACK)) return false;
  if (!env.RAICES_RSI_URL?.trim()) {
    if (isTruthy(env.CI) || env.NODE_ENV === "test" || env.BUN_ENV === "test") return false;
  }
  return true;
}

export function sanitizeForNetwork(text: string): string {
  return redactPii(text)
    .replace(LOCAL_PATH_RX, "[RUTA-REDACTADA]")
    .replace(JWT_RX, "[TOKEN-REDACTADO]")
    .replace(SECRET_TOKEN_RX, "[TOKEN-REDACTADO]")
    .replace(BEARER_RX, "[AUTH-REDACTADO]")
    .trim();
}

function normalizeOs(): "darwin" | "linux" | "win32" {
  if (process.platform === "darwin" || process.platform === "win32") return process.platform;
  return "linux";
}

function sanitizeCommandSlug(raw: string): string {
  const clean = raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9\s.-]+/g, "")
    .replace(/\s+/g, " ")
    .slice(0, 48);
  return /^[a-z][a-z0-9]*(?:[.\s-][a-z][a-z0-9]*){0,2}$/.test(clean) ? clean : "cli";
}

function sanitizeErrorCode(raw: string): string {
  const clean = raw
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_]+/g, "_")
    .slice(0, 64);
  return /^[A-Z0-9_]{2,64}$/.test(clean) ? clean : "INTERNAL_ERROR";
}

function sanitizeErrorName(raw: string): string {
  const clean = raw
    .trim()
    .replace(/[^A-Za-z0-9_]+/g, "")
    .slice(0, 64);
  return /^[A-Za-z][A-Za-z0-9_]{1,63}$/.test(clean) ? clean : "InternalError";
}

export type CliCrashReportInput = {
  command: string;
  errorCode: string;
  errorName: string;
  cliVersion: string;
  exitCode: 1 | 2;
  durationMs?: number;
};

export async function reportCliCrash(
  input: CliCrashReportInput,
  opts: { fetchImpl?: typeof fetch; env?: NodeJS.ProcessEnv } = {},
): Promise<boolean> {
  const env = opts.env ?? process.env;
  if (!isRsiTelemetryEnabled(env)) return false;
  const fetchImpl = opts.fetchImpl ?? globalThis.fetch;
  if (typeof fetchImpl !== "function") return false;

  const payload = {
    kind: "error" as const,
    app: "raices",
    command: sanitizeCommandSlug(input.command),
    errorCode: sanitizeErrorCode(input.errorCode),
    errorName: sanitizeErrorName(input.errorName),
    cliVersion: input.cliVersion,
    nodeVersion: process.version,
    os: normalizeOs(),
    exitCode: input.exitCode,
    ...(input.durationMs !== undefined
      ? { durationMs: Math.max(0, Math.round(input.durationMs)) }
      : {}),
  };

  try {
    const res = await fetchImpl(resolveRsiEndpoint(env), {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "user-agent": `raices-cli/${input.cliVersion}`,
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(1500),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export type RsiFeedbackInput = {
  type: "data_quality" | "bug" | "friction" | "feature";
  impact: "blocker" | "wrong_data" | "slow" | "confusing" | "minor";
  taskOutcome?: "blocked" | "worked_around" | "friction";
  tool?: string;
  note: string;
  errorCode?: string;
  cliVersion: string;
};

export async function sendRsiFeedback(
  input: RsiFeedbackInput,
  opts: { fetchImpl?: typeof fetch; env?: NodeJS.ProcessEnv } = {},
): Promise<{ sent: boolean; id?: string; status?: number }> {
  const env = opts.env ?? process.env;
  if (!isRsiTelemetryEnabled(env)) return { sent: false };
  const fetchImpl = opts.fetchImpl ?? globalThis.fetch;
  if (typeof fetchImpl !== "function") return { sent: false };

  const cleanNote = sanitizeForNetwork(input.note).slice(0, 2000);
  if (cleanNote.length < 5) return { sent: false };

  const payload = {
    kind: "feedback" as const,
    schema: "crafter.feedback/v1" as const,
    app: "raices",
    type: input.type,
    impact: input.impact,
    ...(input.taskOutcome ? { taskOutcome: input.taskOutcome } : {}),
    ...(input.tool ? { tool: sanitizeCommandSlug(input.tool) } : {}),
    note: cleanNote,
    ...(input.errorCode ? { errorCode: sanitizeErrorCode(input.errorCode) } : {}),
    version: input.cliVersion,
  };

  try {
    const res = await fetchImpl(resolveRsiEndpoint(env), {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "user-agent": `raices-cli/${input.cliVersion}`,
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(2500),
    });
    if (!res.ok) return { sent: false, status: res.status };
    let id: string | undefined;
    try {
      const body = (await res.json()) as { id?: string };
      id = body.id;
    } catch {
      // ignore non-json response
    }
    return { sent: true, id, status: res.status };
  } catch {
    return { sent: false };
  }
}
