# DESIGN-LOG · `raices` landing (`award-site`)

- **Product:** `@crafter/raices` (`raices` CLI + evergreen skill for LATAM documentary genealogy)
- **Art direction model:** `openai/gpt-6.3-astra` (`xhigh`)
- **Build & visual verification:** `google/gemini-4-neon` + `agent-browser` (`AGENT_BROWSER_NAMESPACE=raices-award`)
- **Date:** 2026-12-27

## 1. The One Idea

> **El sitio ES un pliego de filiación con copia al carbón azul entre dos hojas.**
> *La decisión creativa central: que el momento más memorable de `raices` sea precisamente lo que decide no imprimir.*

### Rejected Candidates (4 killed)
1. **Herbario de apellidos prensados** -> Convierte la genealogía en botánica; no explica por qué una fuente vale más que otra.
2. **Lector de microfilmes parroquiales** -> Empieza demasiado tarde; la investigación arranca en casa y muchos libros no están digitalizados.
3. **Taller de encuadernación familiar** -> Un libro cerrado sugiere una historia resuelta; `raices` muestra huecos y conflictos abiertos.
4. **Registro civil con sello de "verificado"** -> Contradice directamente el producto (`GRADE_IS_COMPUTED`: nadie puede estampar G4).

### Chosen Archetype & Physical Chain
- **Archetype:** `Object hero` (persistent 3-layer Filiation Folio on a lit consultation desk across Hero + 5 chapters).
- **Chain:** Hero (full folio + V/B tab) -> I. Interview (Valdivia/Baldivia ledger) -> II. Catalog (index flap over the same sheet) -> III. Evidence (`«de su padre»` citation brace -> `E-002 · G2`) -> IV. Audit (dark consultation desk `#20252D`, lit sheet spotlighting `E-001 · G1 · 3 personas detrás`) -> V. Privacy (original peels back -> satin blue carbon sheet with 2 physical cut-out reserves -> real `raices tree export` public copy) -> Guide (reverse instruction sheet, zero entry animations) -> Finale (left-margin registration mark `r` expands into the giant bicolor `raices` wordmark above the centered CTA).

### Anti-Clone Test (Goldenset Oct 2026)
- Closest 3 references: **Oryzo** (single physical object), **Daylight** (natural light + editorial serif/grotesk), **David Whyte** (literary rhythm + negative space).
- Differentiator in <5s: Remove the logo and the frame is unmistakably a Spanish-language filiation sheet with a notched `V/B` surname tab and blue carbon reserves omitting living relatives.

## 2. Art Direction & Scroll Model
- **Palette:** Near-monochrome paper/graphite (`#ECEBE5`, `#FCFBF5`, `#191D24`, `#515862`) + ONE accent: carbon-copy blue (`#1746A2`, satin carbon `#173675`). Zero 5-color traffic-light rainbow for `G0..G4`.
- **Typography:** `Newsreader` (variable optical size `opsz`, tight `-0.055em`) + `Archivo` + `IBM_Plex_Mono` (tabular figures).
- **Motion & Easing:** Single easing family in `src/styles/tokens.css` (`--ease-out: cubic-bezier(0.16, 1, 0.3, 1)`, `--ease-inout: cubic-bezier(0.65, 0, 0.35, 1)`). Verified via `grep -rnE "cubic-bezier\(|ease:\s*\"" src/` returning ONLY `tokens.css:41-42`.
- **Scroll Model:** Lenis (`lerp: 0.1`, `1` under reduced motion) driven by ONE clock (`gsap.ticker`, `lagSmoothing(0)`) over native scroll. Color worlds cross-fade via fixed viewport-sized opacity layers (zero full-doc background repaint).

## 3. Visual Critique & Iteration Rounds

### Round 1 (Layout bug fixes outside taste budget, `1440x900` + `390x844`)
- **Captured:** 10 stills in `/tmp/raices-award-stills/`.
- **Real defects caught visually:**
  1. Top `Original` sheet used `absolute inset-0` and overflowed below the container onto the bottom `Ver original / Ver carbón` bar -> fixed with CSS Grid 1x1 stack (`col-start-1 row-start-1`) so container hugs the tallest layer.
  2. `CopySnippet` side-by-side button clipped `npx skills add crafter-station/raices` -> fixed with top action bar + wrapping code line.
  3. Dark desk outer frame (Chapter IV `#20252D`) had dark muted labels -> fixed with adaptive `darkDesk` contrast tokens outside the illuminated paper.
  4. `GiantWordmark` two-leaf `r` dropped below the baseline of `aices` -> fixed to `0.51em` flush baseline alignment.
  5. `G1 · P-001` wrapped onto 2 lines -> widened column to `84px` `whitespace-nowrap`.
  6. Literal backticks inside public copy subhead -> removed.

### Round 2 (`1440x900` + `390x844` + OG + 404)
- **Captured:** `/tmp/raices-award-stills-v2/` (`01`..`09` + `og.png`).
- **Scores (vs `daylight` & `locomotive` contact sheets):**
  - Design: **8.5/10** (distinct materiality, tight serif/mono hierarchy, zero generic SaaS cards)
  - Usability: **9/10** (selectable real commands, keyboard V/B switch, direct carbon slider, real downloadable HTML export, `390px` zero horizontal overflow)
  - Creativity: **9/10** (V/B notched tab + physical carbon reserves powered by real `raices tree export` output)
  - Content: **9/10** (honest demo stopping at G2, zero fabricated G4, zero PII)
- **Micro-gaps caught & fixed immediately:** wrapped `¿también con B?` cleanly at `390px` (`2.75rem` mobile surname), enabled full wrap for long catalog commands, added full Spanish tildes in `GRADE_SCALE`, catalog notes, and OG card.
