# Friction and Build Decisions (`raices`)

## Phase 0: Contract Origin
- **Classification:** `Defined`
- **Owner:** We own the local archive format (`arbol/`), epistemic edge grading (`G0`..`G4`), curated offline LATAM catalog, shared research log, host circuit-breaker, blind verification packets, and GEDCOM 7.0 / Found / static HTML exporters. No third-party scraping or undocumented upstream API is wrapped in v0.1.

## Phase 1: Distribution Target
- **Audience:** JS-ecosystem developers and AI coding agent users across LATAM (Claude Code, Codex, fx, Cursor).
- **Target:** Build to Node (`dist/cli.js` with `#!/usr/bin/env node`), publish to npm as `@crafter/raices` (`engines.node >= 20`, binary `raices`), zero runtime dependencies and zero native addons (`node-gyp` avoided on purpose so `npx @crafter/raices` never fails on fresh machines).
- **Storage decision:** Atomic JSON + append-only JSONL + `objects/<sha256>` + lockfiles instead of native SQLite in v0.1 to keep zero native compilation friction and full Git diffability, behind an isolated `store.ts` boundary.

## Phase 3: Cligentic Block Decisions
Inspected live from `https://cligentic.railly.dev/r/registry.json` on 2026-12-27:

| Block | Decision | Reason |
| :--- | :--- | :--- |
| `detect` | **Hybrid** | Adopted `isWsl`, `isCi`, `isHeadlessLinux`, `hasCommand`, `detectMode`; adapted `shouldColor(stream)` to evaluate `stdout.isTTY` and `stderr.isTTY` independently (prevents piped stdout from killing stderr colors or leaking ANSI). |
| `style` | **Hybrid** | Adopted 256-color semantic styling (`danger`, `warn`, `ok`, `info`, `muted`, `bold`, `dim`) and `visibleWidth`/`padVisible`/`truncateVisible`; wired to per-stream `shouldColor(stream)`. |
| `banner` | **Adopt** | Compact TTY-only vertical gradient wordmark printed exclusively to `stderr` on bare invoke or `--help`. |
| `atomic-write` | **Adopt** | Temp sibling + `fdatasync` + atomic `rename` with POSIX file modes (`0o600` for vault/audit, `0o644` for archive). |
| `audit-log` | **Adopt** | Append-only per-day rotated JSONL in `audit/YYYY-MM-DD.jsonl` (`0o600`) written before mutating archive state. |
| `error-map` | **Adopt** | Typed `AppError` with machine `code`, human message, actionable `hint`, and explicit exit code (`2` user/invariant error, `1` system error). |
| `argv` | **Hybrid** | Adopted zero-dependency POSIX parser; extended with repeatable flags (`--variant`, `--conflict`), strict unknown-flag rejection, and `--params <json>` canonical input interface. |
| `json-mode` | **Reject** | Depends on `picocolors` and emits bare values rather than our published unified envelope `{ version, ok, data, meta, nextSteps }`. Published contract outranks shared block. |
| `next-steps` | **Reject** | Depends on `picocolors` and emits NDJSON to `stderr`; our contract embeds parameterized `nextSteps: [{ cmd, why }]` inside the stdout JSON envelope and renders runnable commands cleanly in human TTY mode. |
| `trust-ladder` | **Reject** | Domain is local-first with no money or external side effects; sized safety directly to the single high-consequence action (`tree export --include-living`), which requires an interactive TTY consent prompt with no `--yes` escape hatch. |

## Phase 4: Safety Sizing
- No network mutations, no billing, no third-party login/scraping in v0.1.
- Real risk surfaces gated explicitly:
  1. Living-person PII (`living: true` by default when death unknown and birth unknown or `<110` years ago; optional local TTY vault `--private-living`; `export` redacts living people and DNIs by default; `--include-living` requires real TTY confirmation with zero `--yes` bypass).
  2. Untrusted archival/OCR text (stripped of bidi and control characters, wrapped as `{ untrusted: true, text }`, never interpolated into `nextSteps`).
  3. Epistemic integrity (`grade` is strictly computed `G0..G4`, manual writes rejected with exit code 2; `not found` rejected without `--control` and `--coverage`; same-family blind verification rejected).
