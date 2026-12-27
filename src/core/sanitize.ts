import type { UntrustedText } from "./types.js";

function isUnsafeCodePoint(cp: number): boolean {
  if (cp <= 0x08 || cp === 0x0b || cp === 0x0c) return true;
  if (cp >= 0x0e && cp <= 0x1f) return true;
  if (cp >= 0x7f && cp <= 0x9f) return true;
  if (cp === 0x061c || (cp >= 0x200b && cp <= 0x200f) || cp === 0xfeff) return true;
  if (cp >= 0x202a && cp <= 0x202e) return true;
  if (cp >= 0x2066 && cp <= 0x2069) return true;
  if (cp >= 0xe0000 && cp <= 0xe007f) return true;
  return false;
}

const ESC = String.fromCharCode(0x1b);
const BEL = String.fromCharCode(0x07);
const ANSI_ESCAPE = new RegExp(
  `${ESC}(?:\\[[0-?]*[ -/]*[@-~]|\\][^${BEL}${ESC}]*(?:${BEL}|${ESC}\\\\)|[@-Z\\\\-_])`,
  "g",
);

const ID_DOC_PATTERN =
  /(?<![\p{L}\p{N}])(?:D\.?N\.?I\.?|L\.?E\.?|C\.?E\.?|C[eé]dula|CURP|CUIT|CUIL|RUT|C\.?C\.?)(?![\p{L}\p{N}])(?:[\s:#.-]*(?:N[°ºo]\.?)?)+(?=[A-Z0-9.-]*\d)[A-Z0-9][A-Z0-9.-]{5,17}(?![\p{L}\p{N}])/giu;
const RAW_EIGHT_DIGIT_DNI =
  /(?<![\p{L}\p{N}])(?:documento|identidad|d\.?n\.?i\.?|l\.?e\.?|c[eé]dula)\D{0,14}(\d{2}\.?\d{3}\.?\d{3}|\d{8})(?![\p{L}\p{N}])/giu;
const EMAIL_PATTERN = /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi;
const PHONE_PATTERN = /(?:\+?\d{1,3}[\s.-]?)?(?:\(?\d{2,4}\)?[\s.-]?)\d{3,4}[\s.-]?\d{3,4}\b/g;

export function stripUnsafeControlChars(input: string): string {
  const withoutAnsi = input.replace(ANSI_ESCAPE, "").replace(/\r\n?/g, "\n");
  let out = "";
  for (const ch of withoutAnsi) {
    const cp = ch.codePointAt(0);
    if (cp !== undefined && !isUnsafeCodePoint(cp)) out += ch;
  }
  return out.trim();
}

export function wrapUntrusted(input: string): UntrustedText {
  return {
    untrusted: true,
    text: stripUnsafeControlChars(input),
  };
}

export type PiiMatch = {
  kind: "dni_or_id" | "email" | "phone";
  sample: string;
};

export function detectPii(text: string): PiiMatch[] {
  const matches: PiiMatch[] = [];
  for (const m of text.matchAll(ID_DOC_PATTERN)) {
    matches.push({ kind: "dni_or_id", sample: m[0] });
  }
  for (const m of text.matchAll(RAW_EIGHT_DIGIT_DNI)) {
    if (m[1] && !matches.some((x) => x.sample.includes(m[1] as string))) {
      matches.push({ kind: "dni_or_id", sample: m[0] });
    }
  }
  for (const m of text.matchAll(EMAIL_PATTERN)) {
    matches.push({ kind: "email", sample: m[0] });
  }
  for (const m of text.matchAll(PHONE_PATTERN)) {
    const digits = m[0].replace(/\D/g, "");
    if (digits.length >= 9 && digits.length <= 15) {
      matches.push({ kind: "phone", sample: m[0] });
    }
  }
  return matches;
}

export function redactPii(text: string): string {
  let out = stripUnsafeControlChars(text);
  out = out.replace(ID_DOC_PATTERN, "[ID-REDACTADO]");
  out = out.replace(RAW_EIGHT_DIGIT_DNI, (full, digits: string) =>
    full.replace(digits, "[ID-REDACTADO]"),
  );
  out = out.replace(EMAIL_PATTERN, "[EMAIL-REDACTADO]");
  out = out.replace(PHONE_PATTERN, (m) => {
    const digits = m.replace(/\D/g, "");
    return digits.length >= 9 && digits.length <= 15 ? "[TEL-REDACTADO]" : m;
  });
  return out;
}

export function sanitizeNextStepArg(value: string): string {
  const clean = stripUnsafeControlChars(value).replace(/[\r\n"'`$;&|<>]/g, "");
  return /\s/.test(clean) ? `"${clean}"` : clean;
}

function foldDiacritics(s: string): string {
  return s
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function accentInsensitiveToken(token: string): string {
  const map: Record<string, string> = {
    a: "[aáàäâã]",
    e: "[eéèëê]",
    i: "[iíìïî]",
    o: "[oóòöôõ]",
    u: "[uúùüû]",
    n: "[nñ]",
    c: "[cç]",
  };
  let out = "";
  for (const ch of foldDiacritics(token)) {
    out += map[ch] ?? escapeRegExp(ch);
  }
  return out;
}

export function buildLivingNamePatterns(names: string[]): RegExp[] {
  const patterns = new Set<string>();
  for (const raw of names) {
    const clean = stripUnsafeControlChars(raw);
    if (!clean || /^familiar\s+vivo$/i.test(clean)) continue;
    const parts = clean.split(/[\s_-]+/).filter((p) => p.length >= 2);
    if (parts.length >= 2) {
      const fullPat = parts.map(accentInsensitiveToken).join("[\\s_-]+");
      patterns.add(fullPat);
      const firstTwo = parts.slice(0, 2).map(accentInsensitiveToken).join("[\\s_-]+");
      patterns.add(firstTwo);
    }
    if (parts[0] && parts[0].length >= 4) {
      patterns.add(accentInsensitiveToken(parts[0]));
    }
  }
  return [...patterns]
    .sort((a, b) => b.length - a.length)
    .map((p) => new RegExp(`(?<![\\p{L}\\p{N}])${p}(?![\\p{L}\\p{N}])`, "giu"));
}

export function redactLivingText(text: string, patterns: RegExp[]): string {
  let out = redactPii(text);
  for (const rx of patterns) {
    out = out.replace(rx, "[Familiar vivo]");
  }
  return out;
}
