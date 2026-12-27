import type { SVGProps } from "react";

type BrandMarkProps = SVGProps<SVGSVGElement> & {
  bicolor?: boolean;
  primaryFill?: string;
  copyFill?: string;
};

/**
 * Exact 24x24 two-leaf "r" emblem:
 * Original shoulder (radii 15/9, deep Peruvian ink) + copy shoulder (radii 7/2, Peruvian carmine / indigo),
 * concentric around (17, 18) with a 2-unit reserve between leaves.
 */
export function BrandMark({
  bicolor = false,
  primaryFill = "currentColor",
  copyFill = "var(--pe-carmine)",
  ...props
}: BrandMarkProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      role="img"
      aria-label="raices"
      {...props}
    >
      <path fill={primaryFill} d="M2 3H8V6A15 15 0 0 1 17 3H22V9H17A9 9 0 0 0 8 18V21H2Z" />
      <path
        fill={bicolor ? copyFill : primaryFill}
        d="M10 21V18A7 7 0 0 1 17 11H22V16H17A2 2 0 0 0 15 18V21Z"
      />
    </svg>
  );
}

export function GiantWordmark() {
  return (
    <div
      className="flex items-baseline justify-center select-none leading-none"
      role="img"
      aria-label="raices"
    >
      <span className="inline-flex items-baseline">
        <BrandMark
          bicolor
          primaryFill="var(--ink)"
          copyFill="var(--pe-carmine)"
          className="h-[0.51em] w-[0.51em] shrink-0"
          style={{ transform: "translateY(0.015em)" }}
          aria-hidden="true"
        />
        <span
          className="font-display font-semibold tracking-[-0.06em] text-[var(--ink)]"
          style={{ marginLeft: "-0.02em" }}
        >
          aices
        </span>
      </span>
    </div>
  );
}
