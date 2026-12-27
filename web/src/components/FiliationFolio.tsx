"use client";

import { useRef } from "react";
import { type CatalogSampleRoute, DEMO_EXPORT_META, DEMO_FOLIO_ROWS } from "../data/folio-data";
import { BrandMark } from "./BrandMark";

export type FolioChapter = "hero" | "ch1" | "ch2" | "ch3" | "ch4" | "ch5";

type FiliationFolioProps = {
  chapter: FolioChapter;
  variantB: boolean;
  onToggleVariant: (next: boolean) => void;
  selectedRoute: CatalogSampleRoute;
  copyProgress: number;
  onCopyProgressChange: (next: number) => void;
  reducedMotion: boolean;
  darkDesk?: boolean;
  compactMobile?: boolean;
};

/**
 * 3-Layer Registered Peruvian Archival Filiation Folio.
 * FIX for Image #5 clipping: ALL 3 layers remain 100% registered in-place (translateY = 0!).
 * Instead of translating the carbon layer off the top of the frame, clean diagonal peel masks
 * reveal:
 *   - 0.00: Full Original sheet
 *   - 0.50 ("Ver carbón"): Top strip Original, FULL middle carbon sheet with BOTH
 *     RESERVA 01 (P-001 VIVA) and RESERVA 02 (P-002 VIVO) 100% unclipped & aligned directly
 *     over rows P-001 and P-002, and Public Copy emerging cleanly below!
 *   - 1.00 ("Ver copia pública"): Full Public Copy generated directly from `raices tree export`.
 */
export function FiliationFolio({
  chapter,
  variantB,
  onToggleVariant,
  selectedRoute,
  copyProgress,
  onCopyProgressChange,
  reducedMotion,
  darkDesk = false,
  compactMobile = false,
}: FiliationFolioProps) {
  const dragStartX = useRef<number | null>(null);

  const clampedCopy = Math.max(0, Math.min(1, copyProgress));
  const showFlap = chapter === "ch2";
  const focusCitation = chapter === "ch3";
  const focusAudit = chapter === "ch4";
  const showCarbonStage = chapter === "ch5" || clampedCopy > 0.02;

  // In-place diagonal peel geometry (zero upward clipping!)
  // At 0.00 -> Original covers 100%.
  // At 0.50 -> Original peels to top 16%/8%; Carbon sheet shows FULL 100% header + RESERVA 01 + RESERVA 02 down to 74%/64%; Public copy shines below!
  // At 1.00 -> Both peel completely away, revealing 100% Public Copy.
  const originalReveal = Math.min(1, clampedCopy / 0.48);
  const originalBottomLeft = Math.max(0, 100 - originalReveal * 100);
  const originalBottomRight = Math.max(0, 100 - originalReveal * 112);

  // Carbon stays 100% anchored at top=0 (never clips RESERVA 01!) and peels away cleanly from 0.52 -> 1.00
  const carbonPeelOut = Math.max(0, Math.min(1, (clampedCopy - 0.52) / 0.44));
  const carbonBottomLeft = Math.max(0, 100 - carbonPeelOut * 100);
  const carbonBottomRight = Math.max(0, 92 - carbonPeelOut * 104);
  const carbonOpacity = showCarbonStage
    ? Math.max(0, 1 - Math.max(0, (clampedCopy - 0.88) / 0.12))
    : 0;

  function handleTabPointerDown(e: React.PointerEvent<HTMLButtonElement>) {
    dragStartX.current = e.clientX;
  }

  function handleTabPointerUp(e: React.PointerEvent<HTMLButtonElement>) {
    if (dragStartX.current === null) return;
    const dx = e.clientX - dragStartX.current;
    dragStartX.current = null;
    if (Math.abs(dx) > 14) {
      onToggleVariant(dx > 0);
    }
  }

  function handleTabKeyDown(e: React.KeyboardEvent<HTMLButtonElement>) {
    if (e.key === "ArrowRight") {
      e.preventDefault();
      onToggleVariant(true);
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      onToggleVariant(false);
    }
  }

  const chapterCode: Record<FolioChapter, string> = {
    hero: "PLIEGO N.° 01 · EXPEDIENTE FICTICIO",
    ch1: "CAP. I · ENTREVISTA Y VARIANTES",
    ch2: "CAP. II · INDICE DE COBERTURA LATAM",
    ch3: "CAP. III · CITA Y GRADO CALCULADO",
    ch4: "CAP. IV · AUDITORIA DE ESLABONES",
    ch5: "CAP. V · COPIA AL CARBON",
  };

  const deskBorder = darkDesk
    ? "border-[var(--hairline-on-dark)]"
    : "border-[var(--hairline-strong)]";
  const deskMuted = darkDesk ? "text-[var(--muted-on-dark)]" : "text-[var(--muted)]";
  const deskInk = darkDesk ? "text-[var(--ink-on-dark)]" : "text-[var(--ink)]";

  return (
    <div
      className="relative w-full select-none"
      style={
        {
          "--t-letter": variantB ? 1 : 0,
          "--t-copy": clampedCopy,
        } as React.CSSProperties
      }
    >
      {/* Editorial broadsheet registration header directly on the desk (no heavy box!) */}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 px-0.5">
        <span className="inline-flex items-center gap-2">
          <span
            className="inline-block h-1.5 w-1.5"
            style={{ backgroundColor: darkDesk ? "var(--accent-on-dark)" : "var(--pe-carmine)" }}
            aria-hidden="true"
          />
          <span className={`font-mono-label ${deskMuted}`}>{chapterCode[chapter]}</span>
        </span>
        <span className={`font-mono-label ${deskMuted}`}>
          {showCarbonStage && clampedCopy >= 0.72
            ? "COPIA PUBLICA · PUBLIC-STRICT"
            : "LIMA · TRUJILLO · CAJAMARCA"}
        </span>
      </div>

      {/* Physical 3-Layer Registered Stack resting directly on the lit desk */}
      <div className="relative grid grid-cols-1 grid-rows-1">
        {/* Subtle physical paper deck stack edges underneath */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-1.5 -bottom-1.5 left-2 top-2 border border-[var(--paper-edge)] bg-[var(--surface-warm)] opacity-75"
        />

        {/* LAYER 3 (BOTTOM): PUBLIC COPY SHEET (generated directly from raices tree export) */}
        <div
          aria-hidden={!showCarbonStage && !reducedMotion}
          className={`folio-copy-sheet relative col-start-1 row-start-1 z-0 flex flex-col justify-between p-5 text-[var(--ink)] sm:p-7 ${
            reducedMotion && clampedCopy < 0.5 ? "invisible" : "visible"
          }`}
        >
          <div>
            <div className="pe-double-rule mb-4" />
            <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[var(--hairline)] pb-3.5">
              <div className="flex items-center gap-2.5">
                <BrandMark
                  bicolor
                  primaryFill="var(--ink)"
                  copyFill="var(--pe-indigo)"
                  className="h-4 w-4 shrink-0"
                />
                <div>
                  <p className="font-mono-label m-0 text-[var(--pe-indigo)]">
                    COPIA PARA COMPARTIR · {DEMO_EXPORT_META.privacyMode}
                  </p>
                  <p className="font-mono-label m-0 text-[var(--muted)]">
                    SALIDA REAL DE RAICES TREE EXPORT
                  </p>
                </div>
              </div>
              <span className="font-mono-label border border-[var(--pe-indigo)] bg-[var(--pe-indigo)]/8 px-2 py-0.5 text-[var(--pe-indigo)]">
                2 VIVOS REDACTADOS
              </span>
            </div>

            <div className="mt-4 divide-y divide-[var(--hairline)]">
              {DEMO_FOLIO_ROWS.map((row) => (
                <div
                  key={`copy-${row.id}`}
                  className="grid grid-cols-[76px_1fr_44px] items-baseline gap-2 py-3 sm:grid-cols-[84px_1fr_92px_46px]"
                >
                  <span className="font-mono-label whitespace-nowrap text-[var(--muted)]">
                    G{row.generation} · {row.id}
                  </span>
                  <div className="min-w-0">
                    <p
                      className={`m-0 truncate text-[15px] sm:text-[16px] ${
                        row.living
                          ? "font-mono-code text-[var(--pe-indigo)]"
                          : "font-display font-semibold text-[var(--ink)]"
                      }`}
                    >
                      {row.publicName}
                    </p>
                    <p className="font-mono-label m-0 mt-0.5 text-[var(--muted)]">
                      {row.living
                        ? "RESERVA SIN CARBON · FECHA Y LUGAR OMITIDOS"
                        : `${row.years} · ${row.place}`}
                    </p>
                  </div>
                  <span className="font-mono-label hidden text-right text-[var(--muted)] sm:block">
                    {row.opaqueGroup ?? "RAIZ"}
                  </span>
                  <span className="font-mono-code text-right text-[13px] font-medium text-[var(--ink)]">
                    {row.grade ?? "-"}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="mt-4 border-t border-[var(--hairline)] pt-3.5">
            <p className="font-mono-label m-0 text-[var(--muted)]">
              CITA REDACTADA · S-002 · IG-02
            </p>
            <p className="font-display m-0 mt-1 text-[16px] leading-[1.45] italic text-[var(--ink)]">
              &ldquo;{DEMO_EXPORT_META.s002PublicQuote}&rdquo;
            </p>
          </div>
        </div>

        {/* LAYER 2 (MIDDLE): SATIN PERUVIAN INDIGO CARBON SHEET — 100% IN-PLACE, ZERO CLIPPING! */}
        {!reducedMotion && showCarbonStage && carbonOpacity > 0.01 ? (
          <div
            aria-hidden="true"
            className="carbon-sheet pointer-events-none relative col-start-1 row-start-1 z-10 flex flex-col justify-between p-5 sm:p-7"
            style={{
              opacity: carbonOpacity,
              clipPath:
                clampedCopy > 0.52
                  ? `polygon(0 0, 100% 0, 100% ${carbonBottomRight}%, 0 ${carbonBottomLeft}%)`
                  : "polygon(0 0, 100% 0, 100% 76%, 0 84%)",
            }}
          >
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/20 pb-3 text-[#f7faff]">
                <span className="font-mono-label tracking-[0.11em]">
                  PAPEL CARBON INDIGO · RESERVA DE PERSONAS VIVAS
                </span>
                <span className="font-mono-label border border-[#f5b727]/60 px-2 py-0.5 text-[#f5b727]">
                  BOVEDA 0o600
                </span>
              </div>

              {/* BOTH physical un-inked reserves visible together, 100% unclipped! */}
              <div className="mt-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 border border-dashed border-[#f5b727]/85 bg-[#fbf9f4] px-3.5 py-3 text-[var(--ink)]">
                  <div>
                    <p className="font-mono-label m-0 text-[var(--pe-carmine)]">
                      RESERVA 01 · P-001 (VIVA)
                    </p>
                    <p className="font-mono-code m-0 mt-0.5 text-[12px] text-[var(--muted)]">
                      Camila Valdivia Mendoza -&gt; Familiar vivo
                    </p>
                  </div>
                  <span className="font-mono-label bg-[var(--pe-carmine)] px-2 py-1 text-white">
                    NO TRANSFIERE
                  </span>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border border-dashed border-[#f5b727]/85 bg-[#fbf9f4] px-3.5 py-3 text-[var(--ink)]">
                  <div>
                    <p className="font-mono-label m-0 text-[var(--pe-carmine)]">
                      RESERVA 02 · P-002 (VIVO)
                    </p>
                    <p className="font-mono-code m-0 mt-0.5 text-[12px] text-[var(--muted)]">
                      Ernesto Valdivia Paredes -&gt; Familiar vivo
                    </p>
                  </div>
                  <span className="font-mono-label bg-[var(--pe-carmine)] px-2 py-1 text-white">
                    NO TRANSFIERE
                  </span>
                </div>

                <div className="border-t border-white/20 pt-3 text-[#dce9fc]">
                  <p className="font-mono-label m-0">
                    P-003 AURELIO VALDIVIA CARDENAS (1936-2012) · TRANSFIERE A LA COPIA
                  </p>
                  <p className="font-mono-label m-0 mt-1.5">
                    P-004 ESTEBAN VALDIVIA SALAZAR (1904-1982) · TRANSFIERE A LA COPIA
                  </p>
                </div>
              </div>
            </div>

            <div className="mt-4 border-t border-white/15 pt-2.5 text-[#9dc7fd]">
              <span className="font-mono-label">
                MASCARA FISICA ACTIVA · CERO DNIs EN EXPORTACION PUBLICA
              </span>
            </div>
          </div>
        ) : null}

        {/* LAYER 1 (TOP): ORIGINAL ARCHIVAL FILIATION FOLIO */}
        <div
          className={`folio-sheet relative col-start-1 row-start-1 z-20 flex flex-col justify-between p-5 text-[var(--ink)] sm:p-7 ${
            reducedMotion && clampedCopy >= 0.5 ? "invisible pointer-events-none" : "visible"
          }`}
          style={
            reducedMotion
              ? undefined
              : {
                  opacity: clampedCopy > 0.45 ? 0 : 1,
                  pointerEvents: clampedCopy > 0.35 ? "none" : "auto",
                  clipPath:
                    clampedCopy > 0.01
                      ? `polygon(0 0, 100% 0, 100% ${originalBottomRight}%, 0 ${originalBottomLeft}%)`
                      : "none",
                }
          }
        >
          <div>
            {/* El Peruano style double-rule archival masthead */}
            <div className="pe-double-rule mb-4" />

            {/* Header with left-margin registration emblem */}
            <div className="flex items-start justify-between gap-3 border-b border-[var(--hairline)] pb-3">
              <div className="flex items-center gap-2.5">
                <BrandMark
                  bicolor
                  primaryFill="var(--ink)"
                  copyFill="var(--pe-carmine)"
                  className="h-4 w-4 shrink-0"
                  aria-hidden="true"
                />
                <div>
                  <p className="font-mono-label m-0 text-[var(--ink)]">FAMILIA VALDIVIA MENDOZA</p>
                  <p className="font-mono-label m-0 text-[var(--muted)]">
                    EXPEDIENTE DE EJEMPLO · FAMILIA FICTICIA
                  </p>
                </div>
              </div>
              <span className="font-mono-label border border-[var(--hairline-strong)] px-2 py-0.5 text-[var(--muted)]">
                ORIGINAL
              </span>
            </div>

            {/* SIGNATURE MOMENT 1: V / B NOTCHED PAPER TAB */}
            <div className="relative mt-4 border-b border-[var(--hairline)] pb-4">
              <div className="flex flex-wrap items-end justify-between gap-2">
                <div className="flex items-baseline">
                  <button
                    type="button"
                    role="switch"
                    aria-checked={variantB}
                    aria-label="Alternar inicial entre V de Valdivia y B de Baldivia"
                    onClick={() => onToggleVariant(!variantB)}
                    onPointerDown={handleTabPointerDown}
                    onPointerUp={handleTabPointerUp}
                    onKeyDown={handleTabKeyDown}
                    className="raices-btn relative mr-1 inline-flex min-h-[44px] min-w-[44px] cursor-pointer items-baseline justify-center border border-dashed border-[var(--pe-carmine)] bg-[var(--pe-gold-wash)] px-2 pt-0.5 pb-0.5 touch-pan-y hover:bg-[var(--pe-gold-sel)]/65"
                  >
                    <span
                      className="font-display block font-semibold leading-[0.88] tracking-[-0.055em]"
                      style={{
                        fontSize: compactMobile ? "2.75rem" : "var(--fs-surname)",
                        color: variantB ? "var(--pe-carmine)" : "var(--ink)",
                      }}
                    >
                      {variantB ? "B" : "V"}
                    </span>
                    <span className="font-mono-label absolute -top-2.5 left-1 bg-[var(--surface)] px-1 text-[9px] text-[var(--pe-carmine)]">
                      {variantB ? "B/V" : "V/B"}
                    </span>
                  </button>
                  <span
                    className="font-display font-semibold leading-[0.88] tracking-[-0.055em] text-[var(--ink)]"
                    style={{
                      fontSize: compactMobile ? "2.75rem" : "var(--fs-surname)",
                    }}
                  >
                    aldivia
                  </span>
                </div>

                <div className="shrink-0 text-right">
                  <p className="font-display m-0 text-[15px] italic text-[var(--pe-carmine)]">
                    ¿también con B?
                  </p>
                  <button
                    type="button"
                    onClick={() => onToggleVariant(!variantB)}
                    className="raices-btn font-mono-label mt-1 cursor-pointer border-b border-[var(--pe-carmine)] pb-0.5 text-[var(--pe-carmine)] hover:opacity-75"
                  >
                    {variantB ? "Volver a V" : "Probar con B"}
                  </button>
                </div>
              </div>

              {/* Twin permanent ledger lines */}
              <div className="mt-3.5 grid grid-cols-1 gap-1 sm:grid-cols-2">
                <div className="flex items-center justify-between border-t border-[var(--hairline)] pt-2">
                  <span className="font-mono-label text-[var(--muted)]">APELLIDO REGISTRADO</span>
                  <span className="font-mono-code text-[13px] font-medium text-[var(--ink)]">
                    Valdivia
                  </span>
                </div>
                <div className="flex items-center justify-between border-t border-[var(--hairline)] pt-2 sm:border-l sm:pl-3">
                  <span className="font-mono-label text-[var(--muted)]">VARIANTE DE BUSQUEDA</span>
                  <span
                    className={`font-mono-code text-[13px] font-medium ${
                      variantB ? "text-[var(--pe-carmine)]" : "text-[var(--ink)]"
                    }`}
                  >
                    Baldivia
                  </span>
                </div>
              </div>
            </div>

            {/* CHAPTER II FLAP */}
            {showFlap ? (
              <div className="mt-3.5 border border-[var(--pe-indigo)]/35 bg-[#eef3f8] p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono-label text-[var(--pe-indigo)]">
                    SOLAPA DE CATALOGO · {selectedRoute.country} ({selectedRoute.maturity})
                  </span>
                  <span
                    className={`font-mono-label border px-1.5 py-0.5 ${
                      selectedRoute.stopSignal
                        ? "border-[var(--pe-carmine)] text-[var(--pe-carmine)]"
                        : "border-[var(--pe-indigo)] text-[var(--pe-indigo)]"
                    }`}
                  >
                    {selectedRoute.status}
                  </span>
                </div>
                <p className="font-mono-code m-0 mt-1.5 text-[12px] text-[var(--ink)]">
                  {selectedRoute.place} · {selectedRoute.years}
                </p>
                <p className="m-0 mt-1 text-[13px] leading-[1.5] text-[var(--ink-2)]">
                  {selectedRoute.note}
                </p>
              </div>
            ) : null}

            {/* CHAPTER III CITATION BRACKET */}
            {focusCitation ? (
              <div className="mt-3.5 border-l-2 border-[var(--pe-carmine)] bg-[var(--pe-gold-wash)]/70 py-2.5 pr-3 pl-3.5">
                <p className="font-mono-label m-0 text-[var(--pe-gold-text)]">
                  S-002 · TRUJILLO · 14 MAY 2013 · AVISO FICTICIO
                </p>
                <p className="font-display m-0 mt-1 text-[15px] leading-[1.42] text-[var(--ink)]">
                  &ldquo;Ernesto Valdivia Paredes solicita sucesion intestada{" "}
                  <mark className="bg-[var(--pe-gold-sel)] px-1 font-semibold text-[var(--ink)]">
                    de su padre
                  </mark>{" "}
                  Aurelio Valdivia Cardenas, fallecido en 2012.&rdquo;
                </p>
                <div className="mt-2 flex items-center gap-2 text-[var(--pe-indigo)]">
                  <svg width="28" height="10" viewBox="0 0 28 10" fill="none" aria-hidden="true">
                    <path d="M1 1V7H26" stroke="currentColor" strokeWidth="1.3" />
                    <path d="M22 4L26 7L22 9.5" stroke="currentColor" strokeWidth="1.3" />
                  </svg>
                  <span className="font-mono-label">
                    E-002 · ERNESTO -&gt; AURELIO · G2 (AVISO OFICIAL)
                  </span>
                </div>
              </div>
            ) : null}

            {/* 4-GENERATION PERMANENT LEDGER TABLE */}
            <div className="mt-3 divide-y divide-[var(--hairline)]">
              {DEMO_FOLIO_ROWS.map((row) => {
                const isWeakest = focusAudit && row.edgeId === "E-001";
                const isCitationRow = focusCitation && row.edgeId === "E-002";
                return (
                  <div
                    key={row.id}
                    className={`grid grid-cols-[76px_1fr_36px] items-baseline gap-2 py-2.5 sm:grid-cols-[84px_1fr_148px_42px] ${
                      isWeakest
                        ? "border-l-2 border-[var(--pe-carmine)] bg-[var(--pe-carmine)]/7 px-2.5 -mx-2.5"
                        : isCitationRow
                          ? "border-l-2 border-[var(--pe-indigo)] bg-[var(--pe-indigo)]/6 px-2.5 -mx-2.5"
                          : ""
                    }`}
                  >
                    <span className="font-mono-label whitespace-nowrap text-[var(--muted)]">
                      G{row.generation} · {row.id}
                    </span>
                    <div className="min-w-0">
                      <p className="font-display m-0 truncate text-[15px] font-semibold text-[var(--ink)] sm:text-[16px]">
                        {row.originalName}
                      </p>
                      <p className="font-mono-label m-0 text-[var(--muted)]">
                        {row.years} · {row.place}
                      </p>
                    </div>
                    <span className="font-mono-label hidden truncate text-right text-[var(--muted)] sm:block">
                      {row.sourceId ? `${row.sourceId} · ${row.sourceLabel}` : "ANCESTRO"}
                    </span>
                    <span
                      className={`font-mono-code text-right text-[13px] font-semibold ${
                        isWeakest
                          ? "text-[var(--pe-carmine)]"
                          : isCitationRow
                            ? "text-[var(--pe-indigo)]"
                            : "text-[var(--ink)]"
                      }`}
                    >
                      {row.grade ?? "-"}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Sheet footer */}
          <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--hairline)] pt-3">
            {focusAudit ? (
              <span className="font-mono-label text-[var(--pe-carmine)]">
                OBSERVACION PRIORITARIA: E-001 · G1 · 3 PERSONAS DETRAS
              </span>
            ) : (
              <span className="font-mono-label text-[var(--muted)]">
                3 VINCULOS · G1 / G2 / G2 · SIN PARTIDA ESCANEADA AUN
              </span>
            )}
            <button
              type="button"
              onClick={() => onCopyProgressChange(clampedCopy >= 0.7 ? 0 : 1)}
              className="raices-btn font-mono-label cursor-pointer border-b border-[var(--pe-indigo)] pb-0.5 text-[var(--pe-indigo)] hover:opacity-75"
            >
              {clampedCopy >= 0.7 ? "Bajar original" : "Levanta la copia"}
            </button>
          </div>
        </div>
      </div>

      {/* Tactile consultation desk controls (outside the sheet, high contrast in both light & dark worlds) */}
      <div
        className={`mt-5 flex flex-wrap items-center justify-between gap-3 border-t ${deskBorder} pt-3.5`}
      >
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onCopyProgressChange(0)}
            className={`raices-btn font-mono-label cursor-pointer border px-3 py-1.5 min-h-[36px] ${
              clampedCopy < 0.25
                ? darkDesk
                  ? "border-[var(--ink-on-dark)] bg-[var(--ink-on-dark)] text-[var(--ink)]"
                  : "border-[var(--ink)] bg-[var(--ink)] text-white"
                : `${deskBorder} ${deskInk} hover:border-[var(--pe-carmine)]`
            }`}
          >
            Ver original
          </button>
          <button
            type="button"
            onClick={() => onCopyProgressChange(0.5)}
            className={`raices-btn font-mono-label cursor-pointer border px-3 py-1.5 min-h-[36px] ${
              clampedCopy >= 0.25 && clampedCopy < 0.78
                ? "border-[var(--pe-indigo)] bg-[var(--pe-indigo-band)] text-[#f7faff]"
                : `${deskBorder} ${deskInk} hover:border-[var(--pe-indigo)]`
            }`}
          >
            Ver carbón
          </button>
          <button
            type="button"
            onClick={() => onCopyProgressChange(1)}
            className={`raices-btn font-mono-label cursor-pointer border px-3 py-1.5 min-h-[36px] ${
              clampedCopy >= 0.78
                ? "border-[var(--pe-carmine)] bg-[var(--pe-carmine)] text-white"
                : `${deskBorder} ${deskInk} hover:border-[var(--pe-carmine)]`
            }`}
          >
            Ver copia pública
          </button>
        </div>

        <label className="flex items-center gap-2.5">
          <span className={`font-mono-label ${deskMuted}`}>CARBON</span>
          <input
            type="range"
            min={0}
            max={100}
            value={Math.round(clampedCopy * 100)}
            onChange={(e) => onCopyProgressChange(Number(e.target.value) / 100)}
            aria-label="Separacion entre original, papel carbon y copia publica"
            className="w-24 accent-[var(--pe-indigo)] sm:w-28"
          />
        </label>
      </div>
    </div>
  );
}
