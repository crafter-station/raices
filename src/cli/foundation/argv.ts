export type ParsedArgs = { _: string[]; [key: string]: unknown };

const BOOLEAN_FLAGS = new Set([
  "json",
  "dryRun",
  "help",
  "h",
  "version",
  "v",
  "privateLiving",
  "strict",
  "includeLiving",
  "root",
  "birthApprox",
  "full",
  "all",
  "raw",
  "send",
]);

function kebabToCamel(s: string): string {
  return s.replace(/-([a-z])/g, (_, c) => c.toUpperCase());
}

function setFlag(result: ParsedArgs, key: string, value: unknown): void {
  const existing = result[key];
  if (existing === undefined) {
    result[key] = value;
  } else if (Array.isArray(existing)) {
    existing.push(value);
  } else {
    result[key] = [existing, value];
  }
}

export function parseArgv(argv: string[] = process.argv.slice(2)): ParsedArgs {
  const result: ParsedArgs = { _: [] };
  let i = 0;
  let stopped = false;

  while (i < argv.length) {
    const arg = argv[i];

    if (stopped || arg === undefined) {
      if (arg !== undefined) result._.push(arg);
      i++;
      continue;
    }

    if (arg === "--") {
      stopped = true;
      i++;
      continue;
    }

    if (arg.startsWith("--")) {
      const eqIdx = arg.indexOf("=");
      if (eqIdx !== -1) {
        const key = kebabToCamel(arg.slice(2, eqIdx));
        setFlag(result, key, arg.slice(eqIdx + 1));
      } else {
        const key = kebabToCamel(arg.slice(2));
        if (BOOLEAN_FLAGS.has(key)) {
          setFlag(result, key, true);
        } else {
          const next = argv[i + 1];
          if (next !== undefined && (!next.startsWith("-") || /^-\d/.test(next))) {
            setFlag(result, key, next);
            i++;
          } else {
            setFlag(result, key, true);
          }
        }
      }
      i++;
      continue;
    }

    if (arg.startsWith("-") && arg.length > 1) {
      for (let j = 1; j < arg.length; j++) {
        setFlag(result, arg[j] as string, true);
      }
      i++;
      continue;
    }

    result._.push(arg);
    i++;
  }

  return result;
}
