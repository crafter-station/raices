"use client";

import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import Lenis from "lenis";
import { useEffect, useRef, useState } from "react";
import {
  AGENT_EVIDENCE_PROMPT,
  AGENT_INTERVIEW_PROMPT,
  AGENT_START_PROMPT,
  CATALOG_ROUTES,
  type CatalogSampleRoute,
  GRADE_SCALE,
  INSTALL_COMMAND,
} from "../data/folio-data";
import { BrandMark, GiantWordmark } from "./BrandMark";
import { CopySnippet } from "./CopySnippet";
import { FiliationFolio, type FolioChapter } from "./FiliationFolio";

const WORLD_COLORS: Record<FolioChapter | "guide", string> = {
  hero: "var(--world-hero)",
  ch1: "var(--world-ch1)",
  ch2: "var(--world-ch2)",
  ch3: "var(--world-ch3)",
  ch4: "var(--world-ch4)",
  ch5: "var(--world-ch5)",
  guide: "var(--world-guide)",
};

const CHAPTER_NUM: Record<FolioChapter | "guide", string> = {
  hero: "00 / 05",
  ch1: "01 / 05",
  ch2: "02 / 05",
  ch3: "03 / 05",
  ch4: "04 / 05",
  ch5: "05 / 05",
  guide: "GUIA",
};

export function RaicesExperience() {
  const [activeWorld, setActiveWorld] = useState<FolioChapter | "guide">("hero");
  const [activeChapter, setActiveChapter] = useState<FolioChapter>("hero");
  const [scrollProgress, setScrollProgress] = useState(0);
  const [variantB, setVariantB] = useState(false);
  const [selectedRoute, setSelectedRoute] = useState<CatalogSampleRoute>(CATALOG_ROUTES[1]);
  const [copyProgress, setCopyProgress] = useState(0);
  const [manualCopyOverride, setManualCopyOverride] = useState(false);
  const [refusalDemo, setRefusalDemo] = useState<"--grade G4" | "--verified" | null>(null);
  const [reducedMotion, setReducedMotion] = useState(false);

  const manualOverrideRef = useRef(false);
  manualOverrideRef.current = manualCopyOverride;

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const syncPreference = () => setReducedMotion(mq.matches);
    syncPreference();
    mq.addEventListener("change", syncPreference);
    return () => mq.removeEventListener("change", syncPreference);
  }, []);

  // ONE animation clock: GSAP ticker drives Lenis, Lenis updates ScrollTrigger, lagSmoothing(0)
  useEffect(() => {
    gsap.registerPlugin(ScrollTrigger);

    const prefersReduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const lenis = new Lenis({
      lerp: prefersReduced ? 1 : 0.1,
      smoothWheel: !prefersReduced,
    });

    lenis.on("scroll", ({ progress }: { progress: number }) => {
      ScrollTrigger.update();
      setScrollProgress(Math.max(0, Math.min(1, progress)));
    });

    const tick = (time: number) => {
      lenis.raf(time * 1000);
    };
    gsap.ticker.add(tick);
    gsap.ticker.lagSmoothing(0);

    const triggers: ScrollTrigger[] = [];

    const chapterSelectors: Array<{
      id: string;
      world: FolioChapter | "guide";
      folio?: FolioChapter;
    }> = [
      { id: "#hero", world: "hero", folio: "hero" },
      { id: "#entrevista", world: "ch1", folio: "ch1" },
      { id: "#catalogo", world: "ch2", folio: "ch2" },
      { id: "#evidencia", world: "ch3", folio: "ch3" },
      { id: "#auditoria", world: "ch4", folio: "ch4" },
      { id: "#privacidad", world: "ch5", folio: "ch5" },
      { id: "#guia", world: "guide" },
      { id: "#finale", world: "guide" },
    ];

    for (const item of chapterSelectors) {
      const el = document.querySelector(item.id);
      if (!el) continue;
      triggers.push(
        ScrollTrigger.create({
          trigger: el,
          start: "top 52%",
          end: "bottom 48%",
          onEnter: () => {
            setActiveWorld(item.world);
            if (item.folio) setActiveChapter(item.folio);
          },
          onEnterBack: () => {
            setActiveWorld(item.world);
            if (item.folio) setActiveChapter(item.folio);
          },
        }),
      );
    }

    // Scrub Signature Moment 2 ("Levanta el carbon") reversibly on #privacidad
    const privacyEl = document.querySelector("#privacidad");
    if (privacyEl && !prefersReduced) {
      triggers.push(
        ScrollTrigger.create({
          trigger: privacyEl,
          start: "top 65%",
          end: "bottom 55%",
          scrub: true,
          onUpdate: (self) => {
            if (!manualOverrideRef.current) {
              setCopyProgress(Math.round(self.progress * 100) / 100);
            }
          },
          onLeaveBack: () => {
            if (!manualOverrideRef.current) setCopyProgress(0);
          },
        }),
      );
    }

    return () => {
      for (const st of triggers) st.kill();
      gsap.ticker.remove(tick);
      lenis.destroy();
    };
  }, []);

  function handleManualCopyChange(next: number) {
    setManualCopyOverride(true);
    setCopyProgress(next);
  }

  const isDarkWorld = activeWorld === "ch4";

  return (
    <div className="relative min-h-[100svh]">
      {/* Viewport-sized opacity-only Peruvian color world layers */}
      {(Object.keys(WORLD_COLORS) as Array<FolioChapter | "guide">).map((worldKey) => (
        <div
          key={worldKey}
          aria-hidden="true"
          className="world-backdrop"
          style={{
            backgroundColor: WORLD_COLORS[worldKey],
            opacity: activeWorld === worldKey ? 1 : 0,
          }}
        />
      ))}

      {/* Directional studio desk lighting */}
      <div aria-hidden="true" className="desk-lighting" />

      {/* Continuous Peruvian carmine scroll hairline driven by Lenis */}
      <div
        aria-hidden="true"
        className="fixed top-0 left-0 z-40 h-[2px] w-full origin-left"
        style={{
          backgroundColor: isDarkWorld ? "var(--pe-gold)" : "var(--pe-carmine)",
          transform: `scaleX(${scrollProgress})`,
        }}
      />

      {/* Content plane */}
      <div
        className={`relative z-10 ${
          isDarkWorld ? "text-[var(--ink-on-dark)]" : "text-[var(--ink)]"
        }`}
      >
        {/* Minimal editorial masthead header (leyes-pe Peruvian discipline) */}
        <header
          className={`sticky top-0 z-30 border-b ${
            isDarkWorld
              ? "border-[var(--hairline-on-dark)] bg-[#03193c]/94"
              : "border-[var(--hairline)] bg-[var(--bg)]/92"
          }`}
        >
          <div className="mx-auto flex max-w-[1440px] items-center justify-between px-5 py-3.5 lg:px-[72px]">
            <div className="flex items-center gap-4">
              <a href="#hero" className="inline-flex items-center gap-2.5 no-underline">
                <BrandMark
                  bicolor
                  primaryFill={isDarkWorld ? "var(--ink-on-dark)" : "var(--ink)"}
                  copyFill={isDarkWorld ? "var(--pe-gold)" : "var(--pe-carmine)"}
                  className="h-6 w-6"
                />
                <span className="font-display text-[22px] font-semibold tracking-[-0.055em]">
                  raices
                </span>
              </a>
              <span
                className="font-mono-label hidden border-l pl-4 md:inline"
                style={{
                  borderColor: isDarkWorld ? "var(--hairline-on-dark)" : "var(--hairline-strong)",
                  color: isDarkWorld ? "var(--muted-on-dark)" : "var(--muted)",
                }}
              >
                {CHAPTER_NUM[activeWorld]} · CRAFTER STATION
              </span>
            </div>

            <nav aria-label="Navegacion principal" className="flex items-center gap-6">
              <a
                href="#guia"
                className="raices-btn font-mono-label no-underline hover:text-[var(--pe-carmine)]"
              >
                Guía
              </a>
              <a
                href="https://www.npmjs.com/package/@crafter/raices"
                target="_blank"
                rel="noreferrer"
                className="raices-btn font-mono-label hidden no-underline hover:text-[var(--pe-carmine)] sm:inline"
              >
                npm
              </a>
              <a
                href="https://github.com/crafter-station/raices"
                target="_blank"
                rel="noreferrer"
                className="raices-btn font-mono-label no-underline hover:text-[var(--pe-carmine)]"
              >
                GitHub
              </a>
            </nav>
          </div>
        </header>

        {/* STORYTELLING STAGE: Hero + 5 Chained Chapters with ONE persistent Folio on desktop */}
        <main className="mx-auto max-w-[1440px] px-5 lg:px-[72px]">
          {/* Peruvian archival dateline bar */}
          <div
            className="flex flex-wrap items-center justify-between gap-2 border-b py-2.5"
            style={{
              borderColor: isDarkWorld ? "var(--hairline-on-dark)" : "var(--hairline)",
              color: isDarkWorld ? "var(--muted-on-dark)" : "var(--muted)",
            }}
          >
            <span className="font-mono-label">
              EDICION LATAM · PERU PROBADO · AR / MX / CO / CL
            </span>
            <span className="font-mono-label">
              ESCALA G0-G4 CALCULADA · COPIA PUBLICA SIN VIVOS
            </span>
          </div>

          <div className="lg:grid lg:grid-cols-12 lg:gap-12">
            {/* LEFT 5 COLUMNS: Narrative Chapters */}
            <div className="lg:col-span-5">
              {/* HERO */}
              <section
                id="hero"
                className="flex min-h-[calc(100svh-104px)] flex-col justify-center py-10 lg:py-14"
              >
                <p className="font-mono-label m-0 text-[var(--pe-carmine)]">
                  @CRAFTER/RAICES · CLI AGENT-FIRST + SKILL
                </p>
                <h1
                  className="font-display m-0 mt-4 font-semibold leading-[0.93] tracking-[-0.055em]"
                  style={{ fontSize: "var(--fs-hero)" }}
                >
                  Cada dato con su <em className="italic text-[var(--pe-carmine)]">partida</em>.
                </h1>
                <p className="m-0 mt-5 max-w-[46ch] text-[17px] leading-[1.58] text-[var(--ink-2)]">
                  Tu árbol genealógico con tu agente de IA. Hecho para los apellidos y archivos de
                  Latinoamérica.
                </p>

                <div className="mt-7 max-w-[470px]">
                  <CopySnippet
                    code={INSTALL_COMMAND}
                    label="INSTALACION · NODE >= 20 · 0 DEPS"
                    buttonLabel="Copiar instalación"
                    copiedLabel="Copiado"
                  />
                </div>

                <div className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-2">
                  <a
                    href="#entrevista"
                    className="raices-btn font-mono-label border-b-2 border-[var(--pe-carmine)] pb-0.5 text-[var(--pe-carmine)] no-underline hover:opacity-75"
                  >
                    Ver el caso Valdivia Mendoza
                  </a>
                  <a
                    href="#guia"
                    className="raices-btn font-mono-label text-[var(--pe-indigo)] no-underline hover:opacity-75"
                  >
                    Ir a la guía de 10 minutos
                  </a>
                </div>

                <p className="font-mono-label m-0 mt-8 text-[var(--muted)]">
                  Claude Code · Codex · fx · Código abierto · MIT
                </p>

                {/* Mobile editorial crop: V/B tab visible right in the first viewport */}
                <div className="mt-8 lg:hidden">
                  <FiliationFolio
                    chapter={activeChapter}
                    variantB={variantB}
                    onToggleVariant={setVariantB}
                    selectedRoute={selectedRoute}
                    copyProgress={copyProgress}
                    onCopyProgressChange={handleManualCopyChange}
                    reducedMotion={reducedMotion}
                    compactMobile
                  />
                </div>
              </section>

              {/* CHAPTER I: LA ENTREVISTA */}
              <section
                id="entrevista"
                className="flex min-h-[82svh] flex-col justify-center border-t border-[var(--hairline)] py-16 lg:min-h-[112svh]"
              >
                <p className="font-mono-label m-0 text-[var(--pe-carmine)]">I / LA ENTREVISTA</p>
                <h2
                  className="font-display m-0 mt-3 font-semibold leading-[0.95] tracking-[-0.05em]"
                  style={{ fontSize: "var(--fs-chapter)" }}
                >
                  ¿Valdivia o Baldivia?
                </h2>
                <p className="m-0 mt-5 max-w-[52ch] text-[16px] leading-[1.62] text-[var(--ink-2)]">
                  Antes de buscar en internet, llama a quien se acuerda. Pregúntale por el segundo
                  apellido, el pueblo exacto y quién guardó los papeles. A veces, el nombre de una
                  madrina ayuda más que otra tarde buscando en un índice.
                </p>
                <p className="m-0 mt-3 max-w-[52ch] text-[16px] leading-[1.62] text-[var(--muted)]">
                  En esta familia aparecen las dos grafías. Guardamos ambas con{" "}
                  <code className="font-mono-code text-[14px] text-[var(--ink)]">--variant</code>{" "}
                  sin borrar el apellido registrado.
                </p>

                <div className="mt-6 flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setVariantB((prev) => !prev)}
                    className="raices-btn font-mono-label cursor-pointer border border-[var(--pe-carmine)] bg-[var(--pe-carmine)] px-4 py-2.5 text-white min-h-[44px] hover:bg-[var(--pe-carmine-deep)]"
                  >
                    {variantB ? "Volver a Valdivia (V)" : "Probar con B (Baldivia)"}
                  </button>
                  <span className="font-mono-label text-[var(--muted)]">
                    S-001 · E-001 · G1 ORAL
                  </span>
                </div>

                <div className="mt-6">
                  <CopySnippet
                    code={AGENT_INTERVIEW_PROMPT}
                    label="PROMPT PARA TU AGENTE"
                    buttonLabel="Copiar prompt"
                    compact
                  />
                </div>
              </section>

              {/* CHAPTER II: EL CATALOGO */}
              <section
                id="catalogo"
                className="flex min-h-[88svh] flex-col justify-center border-t border-[var(--hairline)] py-16 lg:min-h-[115svh]"
              >
                <p className="font-mono-label m-0 text-[var(--pe-indigo)]">II / EL CATALOGO</p>
                <h2
                  className="font-display m-0 mt-3 font-semibold leading-[0.95] tracking-[-0.05em]"
                  style={{ fontSize: "var(--fs-chapter)" }}
                >
                  ¿Ese libro está en línea?
                </h2>
                <p className="m-0 mt-5 max-w-[52ch] text-[16px] leading-[1.62] text-[var(--ink-2)]">
                  Un archivo puede existir y no estar digitalizado. También puede tener un índice
                  público y las imágenes restringidas. Consulta el catálogo offline antes de gastar
                  tokens buscando algo que solo se puede pedir en persona.
                </p>

                {/* Interactive LATAM route picker */}
                <div className="mt-6 flex flex-wrap gap-2">
                  {CATALOG_ROUTES.map((route) => {
                    const active = route.id === selectedRoute.id;
                    return (
                      <button
                        key={route.id}
                        type="button"
                        onClick={() => setSelectedRoute(route)}
                        className={`raices-btn font-mono-label cursor-pointer border px-3 py-2 min-h-[40px] ${
                          active
                            ? "border-[var(--pe-indigo)] bg-[var(--pe-indigo)] text-white"
                            : "border-[var(--hairline-strong)] bg-[var(--surface)] text-[var(--ink)] hover:border-[var(--pe-indigo)]"
                        }`}
                      >
                        {route.country} · {route.place.split("/")[0].trim()}
                      </button>
                    );
                  })}
                </div>

                <div className="mt-4 border border-[var(--hairline-strong)] bg-[var(--surface)] p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono-label text-[var(--ink)]">
                      {selectedRoute.place} ({selectedRoute.years})
                    </span>
                    <span
                      className="font-mono-label"
                      style={{
                        color: selectedRoute.stopSignal ? "var(--pe-carmine)" : "var(--pe-indigo)",
                      }}
                    >
                      {selectedRoute.status}
                    </span>
                  </div>
                  <p className="m-0 mt-2 text-[14px] leading-[1.55] text-[var(--ink-2)]">
                    {selectedRoute.note}
                  </p>
                  <p className="font-mono-label m-0 mt-2.5 text-[var(--muted)]">
                    PORTAL: {selectedRoute.portal}
                  </p>
                </div>

                <div className="mt-4">
                  <CopySnippet
                    code={selectedRoute.command}
                    label="COMANDO CATALOGO OFFLINE"
                    buttonLabel="Copiar comando"
                    compact
                  />
                </div>

                <p className="font-mono-label m-0 mt-5 text-[var(--muted)]">
                  Perú: probado · Argentina, México, Colombia y Chile: experimental
                </p>
              </section>

              {/* CHAPTER III: LA EVIDENCIA */}
              <section
                id="evidencia"
                className="flex min-h-[96svh] flex-col justify-center border-t border-[var(--hairline)] py-16 lg:min-h-[135svh]"
              >
                <p className="font-mono-label m-0 text-[var(--pe-gold-text)]">III / LA EVIDENCIA</p>
                <h2
                  className="font-display m-0 mt-3 font-semibold leading-[0.95] tracking-[-0.05em]"
                  style={{ fontSize: "var(--fs-chapter)" }}
                >
                  Dos palabras: &laquo;su padre&raquo;.
                </h2>
                <p className="m-0 mt-5 max-w-[52ch] text-[16px] leading-[1.62] text-[var(--ink-2)]">
                  El aviso de sucesión de Aurelio vincula dos generaciones con grado{" "}
                  <strong className="font-semibold text-[var(--pe-indigo)]">G2</strong>. Todavía
                  falta leer la partida escaneada para llegar a G3. Dos copias del mismo libro
                  siguen siendo una sola fuente.
                </p>

                {/* Monochrome + indigo G0..G4 ledger */}
                <div className="mt-6 divide-y divide-[var(--hairline)] border-y border-[var(--hairline-strong)]">
                  {GRADE_SCALE.map((g) => (
                    <div key={g.code} className="grid grid-cols-[44px_1fr] gap-3 py-3">
                      <span
                        className={`font-mono-code text-[14px] font-semibold ${
                          g.code === "G2" ? "text-[var(--pe-indigo)]" : "text-[var(--ink)]"
                        }`}
                      >
                        {g.code}
                      </span>
                      <div>
                        <p className="m-0 text-[14px] font-medium text-[var(--ink)]">{g.label}</p>
                        <p className="m-0 mt-0.5 text-[14px] leading-[1.52] text-[var(--muted)]">
                          {g.detail}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Live refusal test: --grade and --verified strictly rejected */}
                <div className="mt-6 border border-[var(--hairline-strong)] bg-[var(--surface)] p-4">
                  <p className="font-mono-label m-0 text-[var(--muted)]">
                    EL AGENTE APORTA PRUEBAS. LA CLI CALCULA EL GRADO.
                  </p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => setRefusalDemo("--grade G4")}
                      className="raices-btn font-mono-code cursor-pointer border border-[var(--hairline-strong)] px-3 py-2 text-[13px] min-h-[40px] hover:border-[var(--pe-carmine)] hover:text-[var(--pe-carmine)]"
                    >
                      Probar `--grade G4`
                    </button>
                    <button
                      type="button"
                      onClick={() => setRefusalDemo("--verified")}
                      className="raices-btn font-mono-code cursor-pointer border border-[var(--hairline-strong)] px-3 py-2 text-[13px] min-h-[40px] hover:border-[var(--pe-carmine)] hover:text-[var(--pe-carmine)]"
                    >
                      Probar `--verified`
                    </button>
                  </div>
                  {refusalDemo ? (
                    <pre className="font-mono-code m-0 mt-3 overflow-x-auto whitespace-pre-wrap border-t border-[var(--hairline)] pt-2.5 text-[12px] leading-[1.55] text-[var(--pe-carmine)]">
                      {`$ raices edge add --child P-002 --parent P-003 ${refusalDemo}\nexit 2 · GRADE_IS_COMPUTED: El grado se calcula desde las fuentes verificadas.`}
                    </pre>
                  ) : null}
                </div>
              </section>

              {/* CHAPTER IV: LA AUDITORIA (LEY-PE DEEP NAVY CONSULTATION DESK #03193C) */}
              <section
                id="auditoria"
                className="flex min-h-[82svh] flex-col justify-center border-t border-[var(--hairline-on-dark)] py-16 lg:min-h-[112svh]"
              >
                <p
                  className="font-mono-label m-0"
                  style={{ color: isDarkWorld ? "var(--pe-gold)" : "var(--pe-carmine)" }}
                >
                  IV / LA AUDITORIA
                </p>
                <h2
                  className="font-display m-0 mt-3 font-semibold leading-[0.95] tracking-[-0.05em]"
                  style={{ fontSize: "var(--fs-chapter)" }}
                >
                  ¿Por dónde sigues mañana?
                </h2>
                <p
                  className="m-0 mt-5 max-w-[52ch] text-[16px] leading-[1.62]"
                  style={{ color: isDarkWorld ? "var(--muted-on-dark)" : "var(--ink-2)" }}
                >
                  En este árbol hay cuatro generaciones. El vínculo más débil está en la primera: de
                  Camila a Ernesto solo tenemos una entrevista, y detrás de esa relación cuelgan
                  tres personas. Antes de seguir hacia 1850, conviene buscar la partida que los une.
                </p>

                <div className="mt-6">
                  <CopySnippet
                    code='raices tree audit --dir "$HOME/mi-arbol" --strict'
                    label="AUDITORIA DE ESLABON MAS DEBIL"
                    buttonLabel="Copiar auditoría"
                    dark={isDarkWorld}
                    compact
                  />
                </div>

                <div
                  className="mt-6 border-l-2 pl-4"
                  style={{ borderColor: isDarkWorld ? "var(--pe-gold)" : "var(--pe-carmine)" }}
                >
                  <p
                    className="font-mono-label m-0"
                    style={{ color: isDarkWorld ? "var(--muted-on-dark)" : "var(--muted)" }}
                  >
                    LA PROXIMA PREGUNTA PARA TU FAMILIA
                  </p>
                  <p className="font-display m-0 mt-1.5 text-[23px] leading-[1.3]">
                    &ldquo;¿Quién guarda una copia de la partida de nacimiento de Camila?&rdquo;
                  </p>
                </div>
              </section>

              {/* CHAPTER V: LA PRIVACIDAD — SIGNATURE MOMENT 2 ("LEVANTA EL CARBON") */}
              <section
                id="privacidad"
                className="flex min-h-[96svh] flex-col justify-center border-t border-[var(--hairline)] py-16 lg:min-h-[145svh]"
              >
                <p className="font-mono-label m-0 text-[var(--pe-indigo)]">V / LA PRIVACIDAD</p>
                <h2
                  className="font-display m-0 mt-3 font-semibold leading-[0.95] tracking-[-0.05em]"
                  style={{ fontSize: "var(--fs-chapter)" }}
                >
                  ¿Qué van a ver tus primos?
                </h2>
                <p className="m-0 mt-5 max-w-[52ch] text-[16px] leading-[1.62] text-[var(--ink-2)]">
                  Al exportar el árbol, los nombres, fechas, DNIs y lugares de quienes siguen vivos
                  quedan redactados por defecto. Su lugar en la familia se conserva. Lo más
                  memorable de <code className="font-mono-code text-[14px]">raices</code> es
                  precisamente lo que decide no imprimir.
                </p>
                <p className="m-0 mt-3 max-w-[52ch] text-[16px] leading-[1.62] text-[var(--muted)]">
                  La bóveda local (<code className="font-mono-code text-[14px]">0o600</code>) es
                  opcional para separar nombres de vivos del archivo principal. Para lecturas
                  ciegas, limpia metadatos EXIF de JPEG y PNG sin dependencias nativas y reemplaza
                  grupos de fuentes por identificadores opacos como{" "}
                  <code className="font-mono-code text-[14px]">IG-01</code>.
                </p>

                <div className="mt-6 flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() => handleManualCopyChange(copyProgress >= 0.7 ? 0 : 1)}
                    className="raices-btn font-mono-label cursor-pointer border border-[var(--pe-indigo-band)] bg-[var(--pe-indigo-band)] px-4 py-2.5 text-white min-h-[44px] hover:bg-[var(--pe-indigo)]"
                  >
                    {copyProgress >= 0.7 ? "Volver al original" : "Levanta el carbón · Ver copia"}
                  </button>
                  <a
                    href="/demo/familia-valdivia-mendoza.html"
                    target="_blank"
                    rel="noreferrer"
                    className="raices-btn font-mono-label inline-flex min-h-[44px] items-center border border-[var(--hairline-strong)] bg-[var(--surface)] px-4 py-2.5 text-[var(--ink)] no-underline hover:border-[var(--pe-carmine)] hover:text-[var(--pe-carmine)]"
                  >
                    Abrir ejemplo HTML real
                  </a>
                </div>

                <p className="font-mono-label m-0 mt-5 text-[var(--muted)]">
                  Exporta a Found · GEDCOM 7.0 · HTML estático (1 archivo)
                </p>

                {/* Mobile Chapter V interactive carbon sheet */}
                <div className="mt-8 lg:hidden">
                  <FiliationFolio
                    chapter="ch5"
                    variantB={variantB}
                    onToggleVariant={setVariantB}
                    selectedRoute={selectedRoute}
                    copyProgress={copyProgress}
                    onCopyProgressChange={handleManualCopyChange}
                    reducedMotion={reducedMotion}
                    compactMobile
                  />
                </div>
              </section>
            </div>

            {/* RIGHT 7 COLUMNS (DESKTOP ONLY): ONE PERSISTENT STICKY FILIATION FOLIO */}
            <div className="hidden lg:col-span-7 lg:block">
              <div className="sticky top-[74px] flex min-h-[calc(100svh-88px)] items-center py-6">
                <FiliationFolio
                  chapter={activeChapter}
                  variantB={variantB}
                  onToggleVariant={setVariantB}
                  selectedRoute={selectedRoute}
                  copyProgress={copyProgress}
                  onCopyProgressChange={handleManualCopyChange}
                  reducedMotion={reducedMotion}
                  darkDesk={isDarkWorld}
                />
              </div>
            </div>
          </div>

          {/* GUIDE: Reverse side of the instruction sheet (calm selectable DOM, zero entry animations) */}
          <section id="guia" className="border-t border-[var(--hairline-strong)] py-20 lg:py-28">
            <div className="max-w-[780px]">
              <p className="font-mono-label m-0 text-[var(--pe-carmine)]">
                REVERSO DE LA HOJA DE INSTRUCCIONES
              </p>
              <h2
                className="font-display m-0 mt-3 font-semibold leading-[0.95] tracking-[-0.05em]"
                style={{ fontSize: "var(--fs-chapter)" }}
              >
                Cómo sacarle el máximo provecho
              </h2>
              <p className="m-0 mt-4 max-w-[60ch] text-[16px] leading-[1.62] text-[var(--ink-2)]">
                Seis pasos para pasar de cero a un expediente auditable en diez minutos, sin quemar
                millones de tokens ni inventar ancestros.
              </p>
            </div>

            <ol className="m-0 mt-12 grid list-none grid-cols-1 gap-10 border-t border-[var(--hairline)] p-0 pt-10 lg:grid-cols-2 lg:gap-x-14 lg:gap-y-12">
              <li>
                <p className="font-mono-label m-0 text-[var(--pe-carmine)]">
                  01 · PREPARA UN ARCHIVO PRIVADO
                </p>
                <p className="m-0 mt-2.5 text-[15px] leading-[1.6] text-[var(--ink-2)]">
                  Instala la CLI y la skill evergreen. Crea el archivo familiar fuera de cualquier
                  repositorio público.
                </p>
                <div className="mt-3.5 space-y-2.5">
                  <CopySnippet
                    code={`npm i -g @crafter/raices\nnpx skills add crafter-station/raices\nraices tree init --dir "$HOME/mi-arbol" --private-living`}
                    label="TERMINAL"
                    buttonLabel="Copiar"
                    compact
                  />
                  <CopySnippet
                    code={AGENT_START_PROMPT}
                    label="PROMPT INICIAL"
                    buttonLabel="Copiar prompt"
                    compact
                  />
                </div>
              </li>

              <li>
                <p className="font-mono-label m-0 text-[var(--pe-carmine)]">
                  02 · HAZ TRES PREGUNTAS EN CASA
                </p>
                <ul className="m-0 mt-2.5 space-y-2 pl-4 text-[15px] leading-[1.6] text-[var(--ink)]">
                  <li>¿Cómo se llamaba tu abuela antes de casarse?</li>
                  <li>¿En qué pueblo o parroquia la bautizaron?</li>
                  <li>¿Quién guarda sus partidas, esquelas o fotos con fechas al dorso?</li>
                </ul>
                <p className="m-0 mt-3 text-[15px] leading-[1.6] text-[var(--muted)]">
                  Pide respuestas abiertas. Si sugieres un apellido en la pregunta, puedes terminar
                  registrando tu propia hipótesis como recuerdo familiar.
                </p>
              </li>

              <li>
                <p className="font-mono-label m-0 text-[var(--pe-indigo)]">
                  03 · COMPRUEBA LA COBERTURA ANTES DE ABRIR UN PORTAL
                </p>
                <p className="m-0 mt-2.5 text-[15px] leading-[1.6] text-[var(--ink-2)]">
                  Revisa qué existe digitalizado y qué búsquedas ya hicieron otros agentes. Una
                  búsqueda sin resultados exige un registro de control positivo.
                </p>
                <div className="mt-3.5">
                  <CopySnippet
                    code={`raices catalog check --country PE --place Cajamarca --years 1900:1910 --event bautismo\nraices log seen --dir "$HOME/mi-arbol" --place Cajamarca`}
                    label="PREFLIGHT"
                    buttonLabel="Copiar"
                    compact
                  />
                </div>
              </li>

              <li>
                <p className="font-mono-label m-0 text-[var(--pe-indigo)]">
                  04 · GUARDA LA PRUEBA JUNTO AL VINCULO Y VERIFICA A CIEGAS
                </p>
                <p className="m-0 mt-2.5 text-[15px] leading-[1.6] text-[var(--ink-2)]">
                  Cuando tengas una partida escaneada, limpia sus EXIF con{" "}
                  <code className="font-mono-code text-[13px]">raices verify blind</code> y entrega
                  el paquete a un modelo de otra familia sin contarle el apellido esperado.
                </p>
                <div className="mt-3.5">
                  <CopySnippet
                    code={AGENT_EVIDENCE_PROMPT}
                    label="PROMPT DE RIGOR"
                    buttonLabel="Copiar prompt"
                    compact
                  />
                </div>
              </li>

              <li>
                <p className="font-mono-label m-0 text-[var(--pe-gold-text)]">
                  05 · TERMINA CADA SESION CON UNA AUDITORIA
                </p>
                <p className="m-0 mt-2.5 text-[15px] leading-[1.6] text-[var(--ink-2)]">
                  Detecta el eslabón más débil desde tu generación hacia atrás y deja una pregunta
                  concreta para la siguiente llamada familiar.
                </p>
                <div className="mt-3.5">
                  <CopySnippet
                    code={`raices tree status --dir "$HOME/mi-arbol"\nraices tree audit --dir "$HOME/mi-arbol" --strict`}
                    label="AUDITORIA"
                    buttonLabel="Copiar"
                    compact
                  />
                </div>
              </li>

              <li>
                <p className="font-mono-label m-0 text-[var(--pe-gold-text)]">
                  06 · COMPARTE UNA COPIA, NO TU ARCHIVO DE TRABAJO
                </p>
                <p className="m-0 mt-2.5 text-[15px] leading-[1.6] text-[var(--ink-2)]">
                  <strong>HTML</strong> para enviar un archivo por WhatsApp a tu familia.{" "}
                  <strong>GEDCOM 7.0</strong> para otras herramientas. <strong>Found</strong> para
                  visualizar generaciones y confianza.
                </p>
                <div className="mt-3.5">
                  <CopySnippet
                    code={`raices tree export --dir "$HOME/mi-arbol" --format html\nraices tree export --dir "$HOME/mi-arbol" --format gedcom7\nraices tree export --dir "$HOME/mi-arbol" --format found`}
                    label="EXPORTACION PUBLIC-STRICT"
                    buttonLabel="Copiar"
                    compact
                  />
                </div>
              </li>
            </ol>
          </section>

          {/* FINALE: Giant Wordmark ABOVE centered primary CTA */}
          <footer
            id="finale"
            className="flex min-h-[82svh] flex-col items-center justify-center border-t border-[var(--hairline-strong)] py-20 text-center"
          >
            <div className="w-full" style={{ fontSize: "clamp(4.75rem, 18vw, 15.5rem)" }}>
              <GiantWordmark />
            </div>

            <p className="font-display m-0 mt-6 text-[28px] font-semibold tracking-[-0.03em] text-[var(--ink)] sm:text-[36px]">
              Empieza por llamar a casa.
            </p>
            <p className="m-0 mt-2 text-[16px] text-[var(--muted)]">Después, abre tu terminal.</p>

            <div className="mt-8 w-full max-w-[470px] text-left">
              <CopySnippet
                code={INSTALL_COMMAND}
                label="INSTALACION RAPIDA"
                buttonLabel="Copiar instalación"
                copiedLabel="Copiado"
              />
            </div>

            <div className="mt-10 flex flex-wrap items-center justify-center gap-x-6 gap-y-2">
              <a
                href="https://github.com/crafter-station/raices"
                target="_blank"
                rel="noreferrer"
                className="raices-btn font-mono-label text-[var(--ink)] no-underline hover:text-[var(--pe-carmine)]"
              >
                GitHub
              </a>
              <a
                href="https://www.npmjs.com/package/@crafter/raices"
                target="_blank"
                rel="noreferrer"
                className="raices-btn font-mono-label text-[var(--ink)] no-underline hover:text-[var(--pe-carmine)]"
              >
                npm (@crafter/raices)
              </a>
              <a
                href="/demo/familia-valdivia-mendoza.html"
                target="_blank"
                rel="noreferrer"
                className="raices-btn font-mono-label text-[var(--ink)] no-underline hover:text-[var(--pe-carmine)]"
              >
                Ejemplo HTML exportado
              </a>
              <a
                href="https://github.com/crafter-station"
                target="_blank"
                rel="noreferrer"
                className="raices-btn font-mono-label text-[var(--muted)] no-underline hover:text-[var(--pe-carmine)]"
              >
                Crafter Station
              </a>
            </div>

            <p className="font-mono-label m-0 mt-8 text-[var(--muted)]">
              Código abierto · Licencia MIT · Hecho en Perú para los archivos de Latinoamérica
            </p>
          </footer>
        </main>
      </div>
    </div>
  );
}
