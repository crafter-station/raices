"use client";

import { useState } from "react";

type CopySnippetProps = {
  code: string;
  buttonLabel?: string;
  copiedLabel?: string;
  dark?: boolean;
  compact?: boolean;
  label?: string;
};

export function CopySnippet({
  code,
  buttonLabel = "Copiar",
  copiedLabel = "Copiado",
  dark = false,
  compact = false,
  label,
}: CopySnippetProps) {
  const [copied, setCopied] = useState(false);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div
      className={`border ${
        dark
          ? "border-[var(--hairline-on-dark)] bg-[#171b22]"
          : "border-[var(--hairline)] bg-[var(--surface)]"
      }`}
    >
      {/* Top action strip prevents command clipping on both 1440px and 390px viewports */}
      <div
        className={`flex items-center justify-between gap-2 border-b px-3.5 py-2 ${
          dark ? "border-[var(--hairline-on-dark)]" : "border-[var(--hairline)]"
        }`}
      >
        <span
          className="font-mono-label"
          style={{ color: dark ? "var(--muted-on-dark)" : "var(--muted)" }}
        >
          {label ?? "TERMINAL"}
        </span>
        <button
          type="button"
          onClick={handleCopy}
          className={`raices-btn font-mono-label shrink-0 cursor-pointer border px-2.5 py-1 min-h-[30px] ${
            copied
              ? "border-[var(--accent)] bg-[var(--accent)] text-[var(--surface)]"
              : dark
                ? "border-[var(--hairline-on-dark)] text-[var(--ink-on-dark)] hover:border-[var(--ink-on-dark)]"
                : "border-[var(--hairline)] text-[var(--ink)] hover:border-[var(--accent)] hover:text-[var(--accent)]"
          }`}
        >
          {copied ? copiedLabel : buttonLabel}
        </button>
      </div>
      <div className={compact ? "px-3.5 py-2.5" : "px-4 py-3.5"}>
        <pre
          className={`font-mono-code m-0 overflow-x-auto whitespace-pre-wrap break-words text-[13px] leading-[1.6] ${
            dark ? "text-[var(--ink-on-dark)]" : "text-[var(--ink)]"
          }`}
        >
          <code>{code}</code>
        </pre>
      </div>
    </div>
  );
}
