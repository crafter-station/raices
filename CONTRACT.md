# Contract (`raices` v0.1)

Este documento fija el contrato público que los agentes de IA y scripts dependen de mantener estable.

## 1. Modo de salida y streams
- `stdout` contiene exclusivamente datos (JSON en modo máquina o vista humana formateada en TTY).
- `stderr` contiene exclusivamente banners, advertencias, prompts de consentimiento TTY y mensajes de error humanos.
- Precedencia de modo: `--json` > `NO_JSON=1` > `!process.stdout.isTTY` (auto JSON) > `human`.
- `--json` significa **siempre** modo de salida. Para JSON de entrada se usa `--params '<json>'`, que prevalece sobre flags individuales.
- `--fields a,b,c` filtra campos antes de la rama de emisión y falla con `UNKNOWN_FIELD` (exit `2`) si ningún campo coincide.

## 2. Envelope JSON (`version: 1`)
Éxito:
```json
{
  "version": 1,
  "ok": true,
  "data": {},
  "meta": {},
  "nextSteps": [{ "cmd": "raices ...", "why": "..." }]
}
```
Error:
```json
{
  "version": 1,
  "ok": false,
  "error": {
    "code": "GRADE_IS_COMPUTED",
    "message": "...",
    "hint": "..."
  }
}
```

## 3. Códigos de salida
- `0`: éxito (incluyendo `--dry-run`, `--help`, `--version`).
- `2`: error de entrada, flag desconocido, violación de invariante epistémica, rechazo de consentimiento TTY, ciclo o cronología imposible, host bloqueado en `pace`, o `tree audit --strict` con hallazgos.
- `1`: error de sistema / E/S / archivo corrupto.

## 4. Invariantes no negociables (exit `2`)
1. `grade` y `verified` nunca son escribibles manualmente (`GRADE_IS_COMPUTED`).
2. `source add --kind imagen` exige `--file` (JPEG/PNG verificado por magic bytes), `--folio` y `--quote`.
3. `edge add` rechaza ciclos (`CYCLE_DETECTED`) y cronologías imposibles (`IMPOSSIBLE_CHRONOLOGY`).
4. `log search` rechaza resultados negativos (`none`, `not found`, `0`, `ninguno`) sin `--control` y `--coverage` (`CONTROL_REQUIRED`).
5. `verify blind` rechaza `--key` dentro de `--out` (`KEY_INSIDE_OUT`) y elimina EXIF/XMP/IPTC/chunks de texto PNG.
6. `verify record` rechaza lecturas ciegas cuyo `--reader-model` sea de la misma familia que `--author-model` (`SAME_MODEL_FAMILY`) y etiqueta `attestation: "autodeclarado"`.
7. `tree export --include-living` exige confirmación interactiva en una TTY real sin `--yes` (`TTY_CONSENT_REQUIRED`).
8. Todo texto archivístico u OCR pasa por `stripUnsafeControlChars` y se almacena como `{ untrusted: true, text }`.
