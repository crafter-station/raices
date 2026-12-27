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

  const originalLift = Math.min(1, clampedCopy / 0.55);
  const carbonShift = Math.max(0, Math.min(1, (clampedCopy - 0.18) / 0.62));
  const originalTranslateY = reducedMotion ? 0 : -originalLift * 62;
  const originalScale = reducedMotion ? 1 : 1 - originalLift * 0.03;
  const carbonTranslateY = reducedMotion ? 0 : -carbonShift * 38;
  const carbonOpacity = showCarbonStage
    ? Math.max(0.18, 1 - Math.max(0, (clampedCopy - 0.55) / 0.45))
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
    hero: "PLIEGO 01 · EXPEDIENTE FICTICIO",
    ch1: "CAP. I · ENTREVISTA Y VARIANTES",
    ch2: "CAP. II · INDICE DE COBERTURA",
    ch3: "CAP. III · CITA Y GRADO CALCULADO",
    ch4: "CAP. IV · AUDITORIA DE ESLABONES",
    ch5: "CAP. V · COPIA AL CARBON",
  };

  const deskBorder = darkDesk ? "border-[var(--hairline-on-dark)]" : "border-[var(--hairline)]";
  const deskBg = darkDesk ? "bg-white/[0.04]" : "bg-black/[0.025]";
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
      {/* Physical consultation desk frame */}
      <div className={`relative border ${deskBorder} ${deskBg} p-3 sm:p-5`}>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <span className={`font-mono-label ${deskMuted}`}>{chapterCode[chapter]}</span>
          <span className={`font-mono-label ${deskMuted}`}>
            {showCarbonStage && clampedCopy >= 0.7
              ? "COPIA PUBLICA · PUBLIC-STRICT"
              : "LIMA · TRUJILLO · CAJAMARCA"}
          </span>
        </div>

        {/* CSS Grid 1x1 registered stack: container ALWAYS hugs the tallest sheet (0 overlap!) */}
        <div className="relative grid grid-cols-1 grid-rows-1 overflow-hidden">
          {/* LAYER 3 (BOTTOM): PUBLIC COPY SHEET (generated directly from raices tree export) */}
          <div
            aria-hidden={!showCarbonStage && !reducedMotion}
            className={`folio-copy-sheet col-start-1 row-start-1 flex flex-col justify-between p-4 text-[var(--ink)] sm:p-6 ${
              reducedMotion && clampedCopy < 0.5 ? "invisible" : "visible"
            }`}
          >
            <div>
              <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[var(--hairline)] pb-3">
                <div className="flex items-center gap-2.5">
                  <BrandMark
                    bicolor
                    primaryFill="var(--ink)"
                    copyFill="var(--accent)"
                    className="h-4 w-4 shrink-0"
                  />
                  <div>
                    <p className="font-mono-label m-0 text-[var(--accent)]">
                      COPIA PARA COMPARTIR · {DEMO_EXPORT_META.privacyMode}
                    </p>
                    <p className="font-mono-label m-0 text-[var(--muted)]">
                      SALIDA REAL DE RAICES TREE EXPORT
                    </p>
                  </div>
                </div>
                <span className="font-mono-label border border-[var(--accent)] px-2 py-0.5 text-[var(--accent)]">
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
                            ? "font-mono-code text-[var(--accent)]"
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

            <div className="mt-4 border-t border-[var(--hairline)] pt-3">
              <p className="font-mono-label m-0 text-[var(--muted)]">
                CITA REDACTADA · S-002 · IG-02
              </p>
              <p className="font-display m-0 mt-1 text-[15px] italic text-[var(--ink)]">
                &ldquo;{DEMO_EXPORT_META.s002PublicQuote}&rdquo;
              </p>
            </div>
          </div>

          {/* LAYER 2 (MIDDLE): SATIN BLUE CARBON SHEET WITH TWO UN-INKED RESERVES */}
          {!reducedMotion && showCarbonStage ? (
            <div
              aria-hidden="true"
              className="carbon-sheet pointer-events-none col-start-1 row-start-1 z-10 p-4 sm:p-6"
              style={{
                opacity: carbonOpacity,
                transform: `translateY(${carbonTranslateY}%)`,
                clipPath:
                  clampedCopy > 0.05
                    ? `polygon(0 0, 100% 0, 100% ${Math.max(12, 100 - carbonShift * 88)}%, 0 ${Math.max(18, 100 - carbonShift * 74)}%)`
                    : "none",
              }}
            >
              <div className="flex items-center justify-between border-b border-white/20 pb-3 text-[#f7f6ef]">
                <span className="font-mono-label tracking-[0.1em]">
                  PAPEL CARBON AZUL · RESERVA DE VIVOS
                </span>
                <span className="font-mono-label opacity-80">0o600</span>
              </div>

              <div className="mt-4 space-y-2.5">
                <div className="flex items-center justify-between border border-dashed border-white/75 bg-[#fcfbf5]/92 px-3 py-2.5 text-[var(--carbon-deep)]">
                  <span className="font-mono-label">RESERVA 01 · P-001 (VIVA)</span>
                  <span className="font-mono-label">NO TRANSFIERE</span>
                </div>
                <div className="flex items-center justify-between border border-dashed border-white/75 bg-[#fcfbf5]/92 px-3 py-2.5 text-[var(--carbon-deep)]">
                  <span className="font-mono-label">RESERVA 02 · P-002 (VIVO)</span>
                  <span className="font-mono-label">NO TRANSFIERE</span>
                </div>
                <div className="border-t border-white/20 pt-2.5 text-[#dce6f7]">
                  <p className="font-mono-label m-0">
                    P-003 AURELIO VALDIVIA CARDENAS · TRANSFIERE A LA COPIA
                  </p>
                  <p className="font-mono-label m-0 mt-1">
                    P-004 ESTEBAN VALDIVIA SALAZAR · TRANSFIERE A LA COPIA
                  </p>
                </div>
              </div>
            </div>
          ) : null}

          {/* LAYER 1 (TOP): ORIGINAL FILIATION FOLIO */}
          <div
            className={`folio-sheet col-start-1 row-start-1 z-20 flex flex-col justify-between p-4 text-[var(--ink)] sm:p-6 ${
              reducedMotion && clampedCopy >= 0.5 ? "invisible pointer-events-none" : "visible"
            }`}
            style={
              reducedMotion
                ? undefined
                : {
                    transform: `translateY(${originalTranslateY}%) scale(${originalScale})`,
                    opacity:
                      clampedCopy > 0.85 ? Math.max(0.08, 1 - (clampedCopy - 0.85) * 6.1) : 1,
                    pointerEvents: clampedCopy > 0.65 ? "none" : "auto",
                    clipPath:
                      clampedCopy > 0.02
                        ? `polygon(0 0, 100% 0, 100% ${Math.max(12, 100 - originalLift * 88)}%, 0 ${Math.max(16, 100 - originalLift * 80)}%)`
                        : "none",
                  }
            }
          >
            <div>
              {/* Header with left-margin registration emblem */}
              <div className="flex items-start justify-between gap-3 border-b border-[var(--hairline)] pb-3">
                <div className="flex items-center gap-2.5">
                  <BrandMark
                    primaryFill="var(--accent)"
                    className="h-4 w-4 shrink-0"
                    aria-hidden="true"
                  />
                  <div>
                    <p className="font-mono-label m-0 text-[var(--ink)]">
                      FAMILIA VALDIVIA MENDOZA
                    </p>
                    <p className="font-mono-label m-0 text-[var(--muted)]">
                      EXPEDIENTE DE EJEMPLO · FAMILIA FICTICIA
                    </p>
                  </div>
                </div>
                <span className="font-mono-label text-[var(--muted)]">ORIGINAL</span>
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
                      className="raices-btn relative mr-0.5 inline-flex min-h-[44px] min-w-[44px] cursor-pointer items-baseline justify-center border border-dashed border-[var(--accent)] bg-[var(--world-ch1)] px-2 pt-0.5 pb-0.5 touch-pan-y hover:bg-[var(--accent)]/8"
                    >
                      <span
                        className="font-display block font-semibold leading-[0.88] tracking-[-0.055em]"
                        style={{
                          fontSize: compactMobile ? "2.75rem" : "clamp(3.75rem, 6.2vw, 6.25rem)",
                          color: variantB ? "var(--accent)" : "var(--ink)",
                        }}
                      >
                        {variantB ? "B" : "V"}
                      </span>
                      <span className="font-mono-label absolute -top-2.5 left-1 bg-[var(--surface)] px-1 text-[9px] text-[var(--accent)]">
                        {variantB ? "B/V" : "V/B"}
                      </span>
                    </button>
                    <span
                      className="font-display font-semibold leading-[0.88] tracking-[-0.055em] text-[var(--ink)]"
                      style={{
                        fontSize: compactMobile ? "2.75rem" : "clamp(3.75rem, 6.2vw, 6.25rem)",
                      }}
                    >
                      aldivia
                    </span>
                  </div>

                  <div className="shrink-0 text-right">
                    <p className="font-display m-0 text-[15px] italic text-[var(--accent)]">
                      ¿también con B?
                    </p>
                    <button
                      type="button"
                      onClick={() => onToggleVariant(!variantB)}
                      className="raices-btn font-mono-label mt-1 cursor-pointer border-b border-[var(--accent)] pb-0.5 text-[var(--accent)] hover:opacity-75"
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
                    <span className="font-mono-label text-[var(--muted)]">
                      VARIANTE DE BUSQUEDA
                    </span>
                    <span
                      className={`font-mono-code text-[13px] font-medium ${
                        variantB ? "text-[var(--accent)]" : "text-[var(--ink)]"
                      }`}
                    >
                      Baldivia
                    </span>
                  </div>
                </div>
              </div>

              {/* CHAPTER II FLAP */}
              {showFlap ? (
                <div className="mt-3 border border-[var(--accent)]/40 bg-[#f5f6f3] p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono-label text-[var(--accent)]">
                      SOLAPA DE CATALOGO · {selectedRoute.country} ({selectedRoute.maturity})
                    </span>
                    <span className="font-mono-label border border-[var(--ink)] px-1.5 py-0.5 text-[var(--ink)]">
                      {selectedRoute.status}
                    </span>
                  </div>
                  <p className="font-mono-code m-0 mt-1.5 text-[12px] text-[var(--ink)]">
                    {selectedRoute.place} · {selectedRoute.years}
                  </p>
                  <p className="m-0 mt-1 text-[13px] leading-[1.45] text-[var(--muted)]">
                    {selectedRoute.note}
                  </p>
                </div>
              ) : null}

              {/* CHAPTER III CITATION BRACKET */}
              {focusCitation ? (
                <div className="mt-3 border-l-2 border-[var(--accent)] bg-[var(--world-ch3)] py-2.5 pr-2 pl-3">
                  <p className="font-mono-label m-0 text-[var(--muted)]">
                    S-002 · TRUJILLO · 14 MAY 2013 · AVISO FICTICIO
                  </p>
                  <p className="font-display m-0 mt-1 text-[15px] leading-[1.4] text-[var(--ink)]">
                    &ldquo;Ernesto Valdivia Paredes solicita sucesion intestada{" "}
                    <mark className="bg-[var(--accent)]/12 px-1 font-semibold text-[var(--accent)]">
                      de su padre
                    </mark>{" "}
                    Aurelio Valdivia Cardenas, fallecido en 2012.&rdquo;
                  </p>
                  <div className="mt-2 flex items-center gap-2 text-[var(--accent)]">
                    <svg width="28" height="10" viewBox="0 0 28 10" fill="none" aria-hidden="true">
                      <path d="M1 1V7H26" stroke="currentColor" strokeWidth="1.2" />
                      <path d="M22 4L26 7L22 9.5" stroke="currentColor" strokeWidth="1.2" />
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
                          ? "bg-[var(--accent)]/10 px-2 -mx-2"
                          : isCitationRow
                            ? "bg-[var(--accent)]/6 px-2 -mx-2"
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
                        className={`font-mono-code text-right text-[13px] font-medium ${
                          isWeakest || isCitationRow ? "text-[var(--accent)]" : "text-[var(--ink)]"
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
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--hairline)] pt-2.5">
              {focusAudit ? (
                <span className="font-mono-label text-[var(--accent)]">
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
                className="raices-btn font-mono-label cursor-pointer border-b border-[var(--accent)] pb-0.5 text-[var(--accent)] hover:opacity-75"
              >
                {clampedCopy >= 0.7 ? "Bajar original" : "Levanta la copia"}
              </button>
            </div>
          </div>
        </div>

        {/* Bottom consultation desk control strip (adaptive contrast on dark desk!) */}
        <div
          className={`mt-3.5 flex flex-wrap items-center justify-between gap-3 border-t ${deskBorder} pt-3`}
        >
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onCopyProgressChange(0)}
              className={`raices-btn font-mono-label cursor-pointer border px-2.5 py-1.5 min-h-[34px] ${
                clampedCopy < 0.3
                  ? darkDesk
                    ? "border-[var(--ink-on-dark)] bg-[var(--ink-on-dark)] text-[var(--ink)]"
                    : "border-[var(--ink)] bg-[var(--ink)] text-[var(--surface)]"
                  : `${deskBorder} ${deskInk} hover:border-[var(--accent)]`
              }`}
            >
              Ver original
            </button>
            <button
              type="button"
              onClick={() => onCopyProgressChange(0.5)}
              className={`raices-btn font-mono-label cursor-pointer border px-2.5 py-1.5 min-h-[34px] ${
                clampedCopy >= 0.3 && clampedCopy < 0.8
                  ? "border-[var(--accent)] bg-[var(--accent)] text-[var(--surface)]"
                  : `${deskBorder} ${deskInk} hover:border-[var(--accent)]`
              }`}
            >
              Ver carbón
            </button>
            <button
              type="button"
              onClick={() => onCopyProgressChange(1)}
              className={`raices-btn font-mono-label cursor-pointer border px-2.5 py-1.5 min-h-[34px] ${
                clampedCopy >= 0.8
                  ? "border-[var(--accent)] bg-[var(--accent)] text-[var(--surface)]"
                  : `${deskBorder} ${deskInk} hover:border-[var(--accent)]`
              }`}
            >
              Ver copia pública
            </button>
          </div>
          <label className="flex items-center gap-2">
            <span className={`font-mono-label ${deskMuted}`}>CARBON</span>
            <input
              type="range"
              min={0}
              max={100}
              value={Math.round(clampedCopy * 100)}
              onChange={(e) => onCopyProgressChange(Number(e.target.value) / 100)}
              aria-label="Separacion entre original, papel carbon y copia publica"
              className="w-24 accent-[var(--accent)] sm:w-28"
            />
          </label>
        </div>
      </div>
    </div>
  );
}
