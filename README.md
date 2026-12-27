# raices

**Tu árbol genealógico con tu agente de IA. Cada dato con su partida. Hecho para los apellidos y archivos de LATAM.**

Funciona con Claude Code, Codex, fx y Cursor. Exporta a **GEDCOM 7.0** (importable directamente en [Found](https://github.com/0xBreadguy/found) con `found import-gedcom`), paquete JSON `raices-found-v1` y HTML estático de un solo archivo, redactando personas vivas por defecto.

## Qué problema resuelve

Cuando le pides a un agente de IA que investigue tu familia sin guardrails, pasan cuatro cosas:
1. Repite las mismas búsquedas en cada subagente y quema decenas de millones de tokens en archivos que ni siquiera están digitalizados.
2. Marca como "verificado" lo que salió de un árbol colaborativo sin fuentes o de un índice con error de OCR.
3. Mezcla nombres, DNIs y datos de familiares vivos en archivos que luego quieres compartir.
4. Ignora cómo funcionan los registros en Hispanoamérica (doble apellido, diarios oficiales del siglo XX, viceparroquias y libros perdidos).

`raices` es la **capa determinista de estado, evidencia y auditoría** para tu agente:
- **El campo `verified` no existe:** el agente carga fuentes y el CLI calcula el grado de cada arista `hijo -> padre` (`G0` hipótesis, `G1` oral, `G2` índice/aviso oficial, `G3` imagen escaneada con hash + folio + cita literal, `G4` `G3` + 2 grupos independientes + lectura ciega cross-family + control de homónimos + 0 conflictos).
- **Preflight offline de archivos LATAM (`catalog check`):** Perú marcado `probado`; Argentina, México, Colombia y Chile marcados `experimental`.
- **Log compartido anti-falso-negativo (`log search`):** rechaza `"none"` / `"not found"` sin `--control` ni `--coverage`, y aplica circuit-breaker por host (`log pace`) ante `403`, `429` o `503`.
- **Privacidad por defecto:** toda persona sin defunción y nacida hace menos de 110 años (o sin fecha) es viva por defecto. Todo `export` redacta vivos y DNIs; incluir vivos exige confirmación interactiva TTY (sin `--yes`). Opcionalmente `--private-living` guarda nombres vivos en una bóveda local `0o600`.

## Instalación rápida

```bash
# 1. Instala el binario global `raices` (o usalo directo con npx @crafter/raices)
npm i -g @crafter/raices

# 2. Inicializa tu archivo familiar privado (fuera de este repo)
npx @crafter/raices init --dir ./mi-arbol --title "Familia Valdivia Mendoza"

# 3. Instala el stub evergreen en tu agente (nunca queda desactualizado)
npx skills add crafter-station/raices
```

Luego pega en tu agente (Claude Code, Codex o fx):

> Ejecuta `raices skills get core` y entrevístame para empezar mi árbol genealógico en ./mi-arbol.

### Skills embebidas (estilo `agent-browser`)

`skills/raices/SKILL.md` es un stub evergreen ligero para `npx skills add`. Las instrucciones completas viven embebidas dentro de la propia CLI para coincidir siempre con la versión instalada:

```bash
raices skills list                         # lista skills disponibles (core, peru, latam)
raices skills get core                     # guia operativa vigente
raices skills get core --full              # incluye entrevista, reglas G0-G4 y apellidos hispanos
raices skills get core --ref interview     # solo una referencia puntual
raices skills get peru                     # guia probada de archivos del Peru
raices skills get latam                    # guias experimentales (AR, MX, CO, CL)
raices skills path core                    # ruta en disco del paquete instalado
```

## Prueba en 10 segundos con la familia ficticia de ejemplo

```bash
raices tree status --dir ./examples/familia-demo
raices tree audit --dir ./examples/familia-demo
raices tree export --dir ./examples/familia-demo --format html --out /tmp/familia-demo.html
```

## Superficie de comandos (`noun verb`)

| Comando | Uso |
| :--- | :--- |
| `raices schema [op]` | Contrato JSON versionado (`version: 1`) para introspección del agente |
| `raices tree init\|status\|audit\|export` | Ciclo del archivo, árbol ASCII, auditoría de eslabones débiles y exportación (`found`, `gedcom7`, `html`) |
| `raices person add\|get\|list` | Personas con doble apellido (`--paterno`, `--materno`), `--variant` y dossier compacto (`--depth 1`) |
| `raices source add\|list` | Fuentes (`imagen`, `indice`, `oral`, `arbol`, `aviso_oficial`) con `independenceGroup` y SHA-256 |
| `raices edge add\|list` | Aristas `hijo -> padre` con cálculo determinista `G0..G4` (rechaza `--grade` manual) |
| `raices catalog check\|list` | Cobertura offline de archivos LATAM antes de buscar |
| `raices log seen\|search\|read\|pace` | Log compartido de búsquedas/folios con `--control` obligatorio y circuit-breaker por host |
| `raices verify blind\|record` | Paquete de imágenes sin EXIF para lectura ciega en un modelo de otra familia |
| `raices skills list\|get\|path` | Skills embebidas siempre sincronizadas con la versión instalada de la CLI |
| `raices feedback add\|list` | Log local JSONL de fricción para mejora recursiva (RSI) |

En entornos sin TTY (pipes o agentes), `raices` emite automáticamente JSON estructurado (`{ version, ok, data, meta, nextSteps }`) en `stdout` y envía diagnósticos y banners solo a `stderr`.

## Límites, telemetría RSI y buenas prácticas

- `raices` **no** hace scraping, **no** extrae cookies y **no** automatiza logins ni captchas en FamilySearch ni portales estatales.
- Todo texto proveniente de archivos u OCR se sanitiza contra caracteres bidi/control y se etiqueta `{ untrusted: true, text }`.
- **Telemetría Crafter RSI (cero PII familiar, opt-out respetado):** únicamente ante errores internos inesperados (`exitCode === 1`), `raices` envía un reporte mínimo y fail-open a `https://rsi.crafter.run/api/public/cli-report` con `{ app, command, errorCode, errorName, cliVersion, nodeVersion, os, exitCode }` (nunca nombres, apellidos, lugares, rutas locales ni argumentos). Los agentes también pueden reportar fricción explícitamente con `raices feedback add --note "..." --send` (redacta rutas, DNIs, emails y tokens). Para desactivar toda comunicación de red: `CRAFTER_TELEMETRY=0`, `RAICES_NO_TELEMETRY=1` o `DO_NOT_TRACK=1`.

## Inspiración y agradecimientos

Construido a partir de lecciones de campo en genealogía peruana y cruzando el trabajo de [`paper-trail`](https://github.com/nachoiacovino/skills/tree/main/skills/paper-trail), [`genealogy-harness`](https://github.com/grod220/genealogy-harness), [`Found`](https://github.com/0xBreadguy/found), [`genealogy-research`](https://github.com/sliday/genealogy-research) y [`genealogy-toolkit`](https://github.com/Tracery-Genealogy/genealogy-toolkit).

## Licencia

MIT
