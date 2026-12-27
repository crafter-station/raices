import { randomUUID } from "node:crypto";
import { appendFileSync, mkdirSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

export type AuditRecord = {
  kind: string;
  command: string;
  result: "pending" | "ok" | "error" | "blocked" | "dry-run";
  auditId?: string;
  meta?: Record<string, unknown>;
  tier?: string;
  profile?: string;
};

type StoredRecord = AuditRecord & {
  ts: string;
};

function todayFilename(): string {
  return `${new Date().toISOString().slice(0, 10)}.jsonl`;
}

export function audit(auditDir: string, record: AuditRecord): void {
  mkdirSync(auditDir, { recursive: true });
  const file = join(auditDir, todayFilename());
  const stored: StoredRecord = { ts: new Date().toISOString(), ...record };
  appendFileSync(file, `${JSON.stringify(stored)}\n`, { mode: 0o600 });
}

export function beginAudit(
  auditDir: string,
  record: Omit<AuditRecord, "result" | "auditId">,
): string {
  const auditId = randomUUID();
  audit(auditDir, { ...record, auditId, result: "pending" });
  return auditId;
}

export function finishAudit(
  auditDir: string,
  auditId: string,
  record: Omit<AuditRecord, "result" | "auditId">,
  result: "ok" | "error" | "blocked" | "dry-run" = "ok",
): void {
  audit(auditDir, { ...record, auditId, result });
}

export function tailAudit(auditDir: string, n = 20): StoredRecord[] {
  let files: string[];
  try {
    files = readdirSync(auditDir)
      .filter((f) => f.endsWith(".jsonl"))
      .sort()
      .reverse();
  } catch {
    return [];
  }

  const results: StoredRecord[] = [];
  for (const file of files) {
    if (results.length >= n) break;
    try {
      const content = readFileSync(join(auditDir, file), "utf8");
      const lines = content.trim().split("\n").filter(Boolean).reverse();
      for (const line of lines) {
        if (results.length >= n) break;
        try {
          results.push(JSON.parse(line) as StoredRecord);
        } catch {
          // skip malformed lines
        }
      }
    } catch {
      // skip unreadable files
    }
  }

  return results;
}
