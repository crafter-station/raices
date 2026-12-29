<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/crafter-station/raices/main/assets/logo-dark.svg" />
  <source media="(prefers-color-scheme: light)" srcset="https://raw.githubusercontent.com/crafter-station/raices/main/assets/logo-light.svg" />
  <img src="https://raw.githubusercontent.com/crafter-station/raices/main/assets/logo-light.svg" alt="raices" width="88" />
</picture>

<h1>raices</h1>

<p>
  <strong>Tu árbol genealógico con tu agente de IA. Cada dato con su partida.</strong>
  <br />
  CLI agent-first y skill open-source hecha para los apellidos y archivos de Latinoamérica.
</p>

<p>
  <a href="https://raices.crafter.run"><strong>raices.crafter.run</strong></a>
  &nbsp;·&nbsp;
  <a href="https://www.npmjs.com/package/@crafter/raices">npm</a>
  &nbsp;·&nbsp;
  <a href="https://github.com/crafter-station/raices/releases">Releases</a>
  &nbsp;·&nbsp;
  <a href="CONTRACT.md">Contrato CLI</a>
  &nbsp;·&nbsp;
  <a href="https://github.com/crafter-station">Crafter Station</a>
</p>

<p>
  <a href="https://www.npmjs.com/package/@crafter/raices"><img src="https://raw.githubusercontent.com/crafter-station/raices/main/assets/badges/npm.svg" alt="npm v0.1.7" height="20" /></a>
  <a href="https://github.com/crafter-station/raices/actions/workflows/ci.yml"><img src="https://github.com/crafter-station/raices/actions/workflows/ci.yml/badge.svg" alt="CI" height="20" /></a>
  <a href="https://www.npmjs.com/package/@crafter/raices"><img src="https://raw.githubusercontent.com/crafter-station/raices/main/assets/badges/provenance.svg" alt="OIDC Provenance" height="20" /></a>
  <a href="https://github.com/crafter-station/raices/blob/main/LICENSE"><img src="https://raw.githubusercontent.com/crafter-station/raices/main/assets/badges/license.svg" alt="MIT license" height="20" /></a>
  <img src="https://raw.githubusercontent.com/crafter-station/raices/main/assets/badges/deps.svg" alt="0 runtime dependencies" height="20" />
</p>

</div>

---

```bash
npm i -g @crafter/raices
npx skills add crafter-station/raices
```

```text
Familia Valdivia Mendoza (Demo Ficticia) · rev 6
4 personas · 3 aristas · 3 fuentes · evidencia documentada 67%

P-001 Familiar vivo (viva)
└── padre [E-001 · G1] P-002 Familiar vivo (vivo)
    └── padre [E-002 · G2] P-003 Aurelio Valdivia Cardenas (1936-2012)
        └── padre [E-003 · G2] P-004 Esteban Valdivia Salazar (1904-1982)

Eslabón más débil: E-001 (G1 · 3 ancestros detrás)
Siguiente paso: buscar partida de nacimiento de P-001 antes de seguir hacia el siglo XIX.
```

Funciona con **Claude Code**, **Codex** y **fx**. Sin dependencias de runtime, sin scraping y con redacción automática de personas vivas al exportar.

## Qué resuelve

Un agente de IA en un chat pierde el árbol al compactar el contexto, mezcla recuerdos familiares con alucinaciones y puede quemar decenas de millones de tokens buscando libros que nunca se digitalizaron.

`raices` le da al agente un **expediente determinista en disco** con cinco guardrails duros:

1. **Grado calculado por arista (`G0` a `G4`), nunca escribible:** `--grade` y `--verified` fallan con `GRADE_IS_COMPUTED` (`exit 2`), y editar `archive.json` a mano dispara `GRADE_TAMPERED`.
2. **Catálogo offline LATAM (`catalog check`):** revisa cobertura, restricciones legales y parroquias matrices antes de lanzar búsquedas. **Perú** (`probado`), **Argentina, México, Colombia y Chile** (`experimental`).
3. **Apellidos hispanos nativos:** paterno, materno y variantes literales (`Valdivia` / `Baldivia`) sin sobrescribir el nombre registrado.
4. **Log compartido y circuit-breaker (`log seen|search|read|pace`):** rechaza un `"not found"` sin registro de control positivo (`--control`) y frena dominios ante `403`/`429`/`503`.
5. **Privacidad por defecto:** toda persona sin defunción o menor de 110 años es viva; exportar a **HTML** (1 archivo), **GEDCOM 7.0** o **Found** redacta nombres, DNIs, fechas y reemplaza grupos de fuentes por códigos opacos (`IG-01`). Bóveda local opcional (`--private-living`, `0o600`) y limpieza EXIF sin dependencias nativas (`verify blind`).

## Primeros 10 minutos

```bash
# 1. Instala el binario global `raices` (Node >= 20, 0 runtime deps)
npm i -g @crafter/raices

# 2. Instala el stub evergreen en tu agente (siempre sincronizado con tu versión instalada)
npx skills add crafter-station/raices

# 3. Crea tu archivo familiar privado fuera de cualquier repo público
raices tree init --dir "$HOME/mi-arbol" --title "Familia Valdivia Mendoza" --private-living
```

Abre Claude Code, Codex o fx y pega esto:

> Ejecuta `raices skills get core` y entrevístame para empezar mi árbol genealógico en `$HOME/mi-arbol`. No abras ningún portal hasta que terminemos la entrevista.

## Escala epistémica calculada (`G0` a `G4`)

| Grado | Significado | Cómo se alcanza |
| :---: | :--- | :--- |
| **G0** | Hipótesis / árbol ajeno | Sin cita primaria compartida |
| **G1** | Tradición oral | Informante identificado (`--kind oral`) |
| **G2** | Índice / aviso oficial | Índice civil o boletín oficial (`El Peruano`, Boletín Oficial AR, DOF MX) |
| **G3** | Partida escaneada | Imagen local válida + `SHA-256` + `--folio` + `--quote` literal directa |
| **G4** | Consenso independiente | `G3` + 2 `independenceGroup` distintos + lectura ciega cross-model (`verify blind` + `verify record`) + control de homónimos + `0` conflictos abiertos |

## Comandos principales

| Comando | Qué hace |
| :--- | :--- |
| `raices schema [op]` | Esquema JSON versionado (`version: 1`) de las 27 operaciones |
| `raices skills list\|get\|path` | Sirve las skills embebidas (`core`, `peru`, `latam`) sincronizadas con el binario |
| `raices tree init\|status\|audit\|export` | Inicializa, muestra árbol ASCII, detecta el eslabón más débil y exporta (`html`, `gedcom7`, `found`) |
| `raices person add\|update\|get\|list` | Registra y enriquece personas con doble apellido, variantes y dossier compacto (`--depth 1`) |
| `raices source add\|list` | Registra fuentes (`oral`, `indice`, `aviso_oficial`, `imagen`) con validación de magia y hash |
| `raices edge add\|resolve` | Crea aristas `hijo -> padre` con grado calculado y resuelve conflictos con motivo auditado |
| `raices catalog check` | Consulta cobertura offline de archivos LATAM antes de buscar |
| `raices log seen\|search\|read\|pace` | Log append-only anti-duplicados con `--control` obligatorio y circuit-breaker |
| `raices verify blind\|record` | Paquete de imagen sin EXIF para lectura ciega en un modelo de otra familia |
| `raices feedback add\|list` | Registra fricción en JSONL local y la envía opcionalmente a Crafter RSI (`--send`) |

## Límites, privacidad y telemetría RSI

- `raices` **no** hace scraping, **no** extrae cookies y **no** automatiza logins ni captchas.
- Todo texto proveniente de documentos u OCR se sanitiza contra escapes ANSI/bidi y se etiqueta `{ untrusted: true, text }`.
- **Telemetría Crafter RSI (cero PII familiar, opt-out respetado):** solo ante errores internos inesperados (`exitCode === 1`), envía un reporte fail-open a `https://rsi.crafter.run/api/public/cli-report` con `{ app, command, errorCode, errorName, cliVersion, nodeVersion, os, exitCode }` (nunca nombres, apellidos, lugares, rutas ni argumentos). Desactiva toda red con `CRAFTER_TELEMETRY=0`, `RAICES_NO_TELEMETRY=1` o `DO_NOT_TRACK=1`.

## Demo incluida (100% ficticia)

```bash
raices tree status --dir examples/familia-demo
raices tree audit --dir examples/familia-demo
raices catalog check --country PE --place Trujillo --years 2013 --event sucesion
```

## Licencia

MIT · [Crafter Station](https://github.com/crafter-station)
