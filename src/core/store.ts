import { createHash, randomUUID } from "node:crypto";
import {
  appendFileSync,
  closeSync,
  existsSync,
  mkdirSync,
  openSync,
  readFileSync,
  statSync,
  unlinkSync,
  writeSync,
} from "node:fs";
import { join, resolve } from "node:path";
import { atomicWrite, atomicWriteJson } from "../cli/foundation/atomic-write.js";
import { beginAudit, finishAudit } from "../cli/foundation/audit-log.js";
import { AppError } from "../cli/foundation/error-map.js";
import { stripImageMetadata } from "./exif.js";
import { computeEdgeGrade } from "./grade.js";
import type {
  Archive,
  Grade,
  LivingVault,
  LivingVaultEntry,
  PaceState,
  PageReadEntry,
  Person,
  SearchLogEntry,
} from "./types.js";

const ARCHIVE_FILE = "archive.json";
const VAULT_FILE = "vault/living.json";

export function resolveWorkspaceDir(explicitDir?: string): string {
  if (explicitDir) return resolve(explicitDir);
  if (process.env.RAICES_DIR) return resolve(process.env.RAICES_DIR);
  if (process.env.RAICES_HOME) return resolve(process.env.RAICES_HOME);
  const cwd = process.cwd();
  if (existsSync(join(cwd, ARCHIVE_FILE))) return cwd;
  return resolve(cwd, "arbol");
}

export function archiveExists(dir: string): boolean {
  return existsSync(join(dir, ARCHIVE_FILE));
}

export function formatPersonName(p: Person, vault?: LivingVault): string {
  if (p.livingVaultRef && vault?.entries[p.livingVaultRef]) {
    const v = vault.entries[p.livingVaultRef];
    if (v) return [v.givenName, v.paterno, v.materno].filter(Boolean).join(" ").trim();
  }
  return [p.givenName, p.paterno, p.materno].filter(Boolean).join(" ").trim() || p.id;
}

export function inferLiving(
  birthYear?: number,
  deathYear?: number,
  explicitLiving?: boolean,
): boolean {
  if (explicitLiving !== undefined) return explicitLiving;
  if (deathYear !== undefined) return false;
  const currentYear = new Date().getUTCFullYear();
  if (birthYear !== undefined && currentYear - birthYear > 110) return false;
  return true;
}

export function nextSequentialId(prefix: string, existingIds: string[]): string {
  let max = 0;
  const rx = new RegExp(`^${prefix}-(\\d+)$`);
  for (const id of existingIds) {
    const m = rx.exec(id);
    if (m?.[1]) {
      const n = Number.parseInt(m[1], 10);
      if (n > max) max = n;
    }
  }
  return `${prefix}-${String(max + 1).padStart(3, "0")}`;
}

function isPidAlive(pid: number): boolean {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (err) {
    const code = (err as NodeJS.ErrnoException).code;
    return code === "EPERM";
  }
}

export function withWorkspaceLock<T>(dir: string, fn: () => T): T {
  mkdirSync(dir, { recursive: true });
  const lockPath = join(dir, ".raices.lock");
  const ownerToken = randomUUID();
  const deadline = Date.now() + 10_000;

  while (true) {
    try {
      const fd = openSync(lockPath, "wx", 0o600);
      try {
        writeSync(fd, JSON.stringify({ pid: process.pid, token: ownerToken, at: Date.now() }));
      } finally {
        closeSync(fd);
      }
      break;
    } catch {
      try {
        const raw = readFileSync(lockPath, "utf8");
        const st = statSync(lockPath);
        let parsed: { pid?: number; token?: string; at?: number } = {};
        try {
          parsed = JSON.parse(raw) as { pid?: number; token?: string; at?: number };
        } catch {
          // treat malformed lock as dead only if older than 5s
        }
        const deadOwner = typeof parsed.pid === "number" && !isPidAlive(parsed.pid);
        const ancientMalformed = typeof parsed.pid !== "number" && Date.now() - st.mtimeMs > 5_000;
        if (deadOwner || ancientMalformed) {
          const currentRaw = readFileSync(lockPath, "utf8");
          if (currentRaw === raw) {
            unlinkSync(lockPath);
            continue;
          }
        }
      } catch {
        // lock already released
      }
      if (Date.now() >= deadline) {
        throw new AppError("WORKSPACE_LOCKED", {
          name: "WorkspaceLockedError",
          human: `El directorio ${dir} está bloqueado por otro proceso activo.`,
          hint: "Espera unos segundos o verifica que no haya otro agente escribiendo a la vez.",
          exitCode: 1,
        });
      }
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 50);
    }
  }

  try {
    return fn();
  } finally {
    try {
      const current = JSON.parse(readFileSync(lockPath, "utf8")) as { token?: string };
      if (current.token === ownerToken) {
        unlinkSync(lockPath);
      }
    } catch {
      // ignore cleanup error
    }
  }
}

export function initArchive(
  dir: string,
  title: string,
  privateLivingMode: boolean,
): { archive: Archive; created: boolean } {
  return withWorkspaceLock(dir, () => {
    if (archiveExists(dir)) {
      throw new AppError("ARCHIVE_EXISTS", {
        name: "ArchiveExistsError",
        human: `Ya existe un archivo genealógico en ${dir}.`,
        hint: `Usa \`raices tree status --dir ${dir}\` para inspeccionarlo o elige otro --dir.`,
        exitCode: 2,
      });
    }

    const now = new Date().toISOString();
    const archive: Archive = {
      config: {
        version: 1,
        title,
        privateLivingMode,
        createdAt: now,
        updatedAt: now,
        revision: 1,
      },
      persons: {},
      sources: {},
      edges: {},
    };
    mkdirSync(join(dir, "objects"), { recursive: true });
    mkdirSync(join(dir, "research-log"), { recursive: true });
    mkdirSync(join(dir, "audit"), { recursive: true });
    mkdirSync(join(dir, "vault"), { recursive: true });

    atomicWrite(join(dir, ".gitignore"), "vault/\naudit/\nresearch-log/\n.raices.lock\n*.tmp\n", {
      mode: 0o644,
    });

    const auditDir = join(dir, "audit");
    const auditId = beginAudit(auditDir, {
      kind: "tree.init",
      command: `raices tree init --dir ${dir}`,
      meta: { title, privateLivingMode },
    });

    try {
      atomicWriteJson(join(dir, ARCHIVE_FILE), archive, { mode: 0o644 });
      if (privateLivingMode) {
        const vault: LivingVault = { version: 1, entries: {} };
        atomicWriteJson(join(dir, VAULT_FILE), vault, { mode: 0o600 });
      }
      finishAudit(
        auditDir,
        auditId,
        {
          kind: "tree.init",
          command: `raices tree init --dir ${dir}`,
          meta: { title, privateLivingMode },
        },
        "ok",
      );
    } catch (err) {
      finishAudit(
        auditDir,
        auditId,
        {
          kind: "tree.init",
          command: `raices tree init --dir ${dir}`,
          meta: { error: err instanceof Error ? err.message : String(err) },
        },
        "error",
      );
      throw err;
    }
    return { archive, created: true };
  });
}

export function loadLivingVault(dir: string): LivingVault {
  const file = join(dir, VAULT_FILE);
  if (!existsSync(file)) return { version: 1, entries: {} };
  try {
    const parsed = JSON.parse(readFileSync(file, "utf8")) as LivingVault;
    if (
      !parsed ||
      typeof parsed !== "object" ||
      !parsed.entries ||
      typeof parsed.entries !== "object"
    ) {
      throw new Error("Estructura inválida en living.json");
    }
    return parsed;
  } catch (err) {
    throw new AppError(
      "VAULT_CORRUPT",
      {
        name: "VaultCorruptError",
        human: `La bóveda de personas vivas (${file}) está corrupta o ilegible; se abortó para no perder registros.`,
        hint: "Restaura vault/living.json desde tu respaldo antes de volver a escribir.",
        exitCode: 1,
      },
      err,
    );
  }
}

export function loadArchive(dir: string): Archive {
  const file = join(dir, ARCHIVE_FILE);
  if (!existsSync(file)) {
    throw new AppError("ARCHIVE_NOT_FOUND", {
      name: "ArchiveNotFoundError",
      human: `No se encontró un archivo genealógico en ${dir}.`,
      hint: `Ejecuta \`raices tree init --dir ${dir}\` para empezar.`,
      exitCode: 2,
    });
  }
  let archive: Archive;
  try {
    archive = JSON.parse(readFileSync(file, "utf8")) as Archive;
  } catch (err) {
    throw new AppError(
      "ARCHIVE_CORRUPT",
      {
        name: "ArchiveCorruptError",
        human: `No se pudo leer ${file} como JSON válido.`,
        hint: "Revisa el historial de Git o los registros en audit/.",
        exitCode: 1,
      },
      err,
    );
  }

  const vault = archive.config?.privateLivingMode ? loadLivingVault(dir) : undefined;
  for (const edge of Object.values(archive.edges ?? {})) {
    const computed = computeEdgeGrade(edge, archive.sources ?? {}, archive.persons ?? {}, vault);
    if (edge.grade !== computed.grade) {
      throw new AppError("GRADE_TAMPERED", {
        name: "GradeTamperedError",
        human: `La arista ${edge.id} declara grado ${edge.grade}, pero la evidencia actual calcula ${computed.grade}.`,
        hint: "No edites `grade` manualmente en archive.json; registra o actualiza evidencia usando la CLI.",
        exitCode: 2,
      });
    }
    edge.gradeReasons = computed.reasons;
  }

  return archive;
}

export function saveArchive(
  dir: string,
  archive: Archive,
  auditKind: string,
  command: string,
  meta?: Record<string, unknown>,
  vault?: LivingVault,
): Archive {
  const effectiveVault =
    vault ?? (archive.config.privateLivingMode ? loadLivingVault(dir) : undefined);
  for (const edge of Object.values(archive.edges)) {
    const computed = computeEdgeGrade(edge, archive.sources, archive.persons, effectiveVault);
    edge.grade = computed.grade;
    edge.gradeReasons = computed.reasons;
  }
  archive.config.updatedAt = new Date().toISOString();
  archive.config.revision += 1;

  const auditDir = join(dir, "audit");
  const auditMeta = { revision: archive.config.revision, ...meta };
  const auditId = beginAudit(auditDir, {
    kind: auditKind,
    command,
    meta: auditMeta,
  });
  try {
    atomicWriteJson(join(dir, ARCHIVE_FILE), archive, { mode: 0o644 });
    finishAudit(auditDir, auditId, { kind: auditKind, command, meta: auditMeta }, "ok");
  } catch (err) {
    finishAudit(
      auditDir,
      auditId,
      {
        kind: auditKind,
        command,
        meta: { ...auditMeta, error: err instanceof Error ? err.message : String(err) },
      },
      "error",
    );
    throw err;
  }
  return archive;
}

export function saveLivingVaultEntry(dir: string, entry: LivingVaultEntry): LivingVault {
  const vault = loadLivingVault(dir);
  vault.entries[entry.personId] = entry;
  atomicWriteJson(join(dir, VAULT_FILE), vault, { mode: 0o600 });
  return vault;
}

export function deleteLivingVaultEntry(dir: string, personId: string): LivingVault {
  const vault = loadLivingVault(dir);
  if (personId in vault.entries) {
    delete vault.entries[personId];
    atomicWriteJson(join(dir, VAULT_FILE), vault, { mode: 0o600 });
  }
  return vault;
}

export function validateImageFile(filePath: string): {
  raw: Buffer;
  sha256: string;
  ext: ".jpg" | ".png";
  bytes: number;
} {
  const abs = resolve(filePath);
  if (!existsSync(abs)) {
    throw new AppError("FILE_NOT_FOUND", {
      name: "FileNotFoundError",
      human: `No existe el archivo de imagen: ${abs}.`,
      hint: "Verifica la ruta pasada a --file.",
      exitCode: 2,
    });
  }
  const raw = readFileSync(abs);
  const { ext } = stripImageMetadata(raw);
  const sha256 = createHash("sha256").update(raw).digest("hex");
  return { raw, sha256, ext, bytes: raw.length };
}

export function storeImageObject(
  dir: string,
  filePath: string,
): { sha256: string; objectPath: string; bytes: number; ext: ".jpg" | ".png" } {
  const { raw, sha256, ext, bytes } = validateImageFile(filePath);
  const relPath = `objects/${sha256}${ext}`;
  const dest = join(dir, relPath);
  if (!existsSync(dest)) {
    atomicWrite(dest, raw, { mode: 0o644 });
  }
  return { sha256, objectPath: relPath, bytes, ext };
}

export type DirectLineStats = {
  ancestorsCount: number;
  edgesCount: number;
  byGrade: Record<Grade, number>;
  documentedPct: number;
  primaryImagePct: number;
};

export type ArchiveStats = {
  personsCount: number;
  livingCount: number;
  sourcesCount: number;
  edgesCount: number;
  byGrade: Record<Grade, number>;
  documentedPct: number;
  primaryImagePct: number;
  maxGeneration: number;
  directLine: DirectLineStats;
};

export function computeArchiveStats(archive: Archive, explicitRootId?: string): ArchiveStats {
  const persons = Object.values(archive.persons);
  const edges = Object.values(archive.edges);
  const byGrade: Record<Grade, number> = { G0: 0, G1: 0, G2: 0, G3: 0, G4: 0 };
  for (const e of edges) byGrade[e.grade] += 1;

  const documented = byGrade.G2 + byGrade.G3 + byGrade.G4;
  const primary = byGrade.G3 + byGrade.G4;
  const documentedPct = edges.length > 0 ? Math.round((documented / edges.length) * 100) : 0;
  const primaryImagePct = edges.length > 0 ? Math.round((primary / edges.length) * 100) : 0;

  let maxGen = persons.length > 0 ? 1 : 0;
  const directByGrade: Record<Grade, number> = { G0: 0, G1: 0, G2: 0, G3: 0, G4: 0 };
  let directEdgesCount = 0;
  let directAncestorsCount = 0;

  const rootId = explicitRootId ?? archive.config.rootPersonId ?? persons[0]?.id;
  if (rootId && archive.persons[rootId]) {
    const up = new Map<string, (typeof edges)[number][]>();
    for (const e of edges) {
      const list = up.get(e.childId) ?? [];
      list.push(e);
      up.set(e.childId, list);
    }
    const gen = new Map<string, number>([[rootId, 1]]);
    const seenEdge = new Set<string>();
    const queue = [rootId];
    while (queue.length > 0) {
      const cur = queue.shift();
      if (!cur) break;
      const g = gen.get(cur) ?? 1;
      if (g > maxGen) maxGen = g;
      for (const e of up.get(cur) ?? []) {
        if (!archive.persons[e.parentId]) continue;
        if (!seenEdge.has(e.id)) {
          seenEdge.add(e.id);
          directEdgesCount += 1;
          directByGrade[e.grade] += 1;
        }
        if (!gen.has(e.parentId)) {
          gen.set(e.parentId, g + 1);
          queue.push(e.parentId);
        }
      }
    }
    directAncestorsCount = Math.max(0, gen.size - 1);
  }

  const directDocumented = directByGrade.G2 + directByGrade.G3 + directByGrade.G4;
  const directPrimary = directByGrade.G3 + directByGrade.G4;
  const directLine: DirectLineStats = {
    ancestorsCount: directAncestorsCount,
    edgesCount: directEdgesCount,
    byGrade: directByGrade,
    documentedPct:
      directEdgesCount > 0 ? Math.round((directDocumented / directEdgesCount) * 100) : 0,
    primaryImagePct:
      directEdgesCount > 0 ? Math.round((directPrimary / directEdgesCount) * 100) : 0,
  };

  return {
    personsCount: persons.length,
    livingCount: persons.filter((p) => p.living).length,
    sourcesCount: Object.keys(archive.sources).length,
    edgesCount: edges.length,
    byGrade,
    documentedPct,
    primaryImagePct,
    maxGeneration: maxGen,
    directLine,
  };
}

export function appendSearchLog(dir: string, entry: SearchLogEntry): void {
  const logDir = join(dir, "research-log");
  mkdirSync(logDir, { recursive: true });
  appendFileSync(join(logDir, "searches.jsonl"), `${JSON.stringify(entry)}\n`, { mode: 0o600 });
}

export function readSearchLog(dir: string): SearchLogEntry[] {
  const file = join(dir, "research-log", "searches.jsonl");
  if (!existsSync(file)) return [];
  return readFileSync(file, "utf8")
    .split("\n")
    .filter(Boolean)
    .flatMap((line) => {
      try {
        return [JSON.parse(line) as SearchLogEntry];
      } catch {
        return [];
      }
    });
}

export function appendPageLog(dir: string, entry: PageReadEntry): void {
  const logDir = join(dir, "research-log");
  mkdirSync(logDir, { recursive: true });
  appendFileSync(join(logDir, "pages.jsonl"), `${JSON.stringify(entry)}\n`, { mode: 0o600 });
}

export function readPageLog(dir: string): PageReadEntry[] {
  const file = join(dir, "research-log", "pages.jsonl");
  if (!existsSync(file)) return [];
  return readFileSync(file, "utf8")
    .split("\n")
    .filter(Boolean)
    .flatMap((line) => {
      try {
        return [JSON.parse(line) as PageReadEntry];
      } catch {
        return [];
      }
    });
}

export function canonicalizeHost(rawHost: string): string {
  const stripped = rawHost
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .split("/")[0]
    ?.split(":")[0]
    ?.replace(/^www\./, "");
  return stripped || rawHost.trim().toLowerCase();
}

export function canonicalizeScope(rawScope?: string): string | undefined {
  if (!rawScope) return undefined;
  const cleaned = rawScope
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .replace(/[^a-z0-9._-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
  if (!cleaned || cleaned === "default") return undefined;
  return cleaned;
}

function paceFile(dir: string, host: string, scope?: string): string {
  const safeHost = canonicalizeHost(host).replace(/[^a-z0-9.-]+/g, "_");
  const safeScope = canonicalizeScope(scope);
  const name = safeScope ? `${safeHost}--${safeScope}.json` : `${safeHost}.json`;
  return join(dir, "research-log", "pace", name);
}

export function loadPaceState(dir: string, host: string, scope?: string): PaceState {
  const canonical = canonicalizeHost(host);
  const canonicalScope = canonicalizeScope(scope);
  const file = paceFile(dir, canonical, canonicalScope);
  const base: PaceState = canonicalScope
    ? { host: canonical, scope: canonicalScope, lastAt: 0, closedUntil: 0, refusals: 0, why: "" }
    : { host: canonical, lastAt: 0, closedUntil: 0, refusals: 0, why: "" };
  if (!existsSync(file)) return base;
  try {
    const parsed = JSON.parse(readFileSync(file, "utf8")) as PaceState;
    return canonicalScope ? { ...parsed, host: canonical, scope: canonicalScope } : parsed;
  } catch {
    return base;
  }
}

export function savePaceState(dir: string, state: PaceState): void {
  atomicWriteJson(paceFile(dir, state.host, state.scope), state, { mode: 0o644 });
}
