import Link from "next/link";
import { BrandMark } from "../components/BrandMark";

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-[100svh] max-w-[680px] flex-col justify-center px-6 py-20">
      <div className="folio-sheet p-8 sm:p-10">
        <div className="flex items-center justify-between border-b border-[var(--hairline)] pb-4">
          <div className="flex items-center gap-2.5">
            <BrandMark bicolor className="h-5 w-5" />
            <span className="font-mono-label text-[var(--muted)]">FOLIO 404</span>
          </div>
          <span className="font-mono-label text-[var(--accent)]">NO LOCALIZADO</span>
        </div>

        <h1 className="font-display m-0 mt-6 text-[42px] font-semibold leading-[0.98] tracking-[-0.045em] text-[var(--ink)]">
          Este folio no está en el legajo.
        </h1>
        <p className="m-0 mt-4 text-[16px] leading-[1.6] text-[var(--muted)]">
          Como en un archivo parroquial: antes de declarar una ausencia, vuelve al índice principal
          del expediente.
        </p>

        <div className="mt-7">
          <Link
            href="/"
            className="raices-btn font-mono-label inline-flex min-h-[44px] items-center border border-[var(--accent)] bg-[var(--accent)] px-4 py-2 text-[var(--surface)] no-underline hover:opacity-90"
          >
            Volver al pliego principal
          </Link>
        </div>
      </div>
    </main>
  );
}
