const ESCAPES =
  /[\u001B\u009B][[\]()#;?]*(?:(?:(?:[a-zA-Z\d]*(?:;[-a-zA-Z\d\/#&.:=?%@~_]*)*)?\u0007)|(?:(?:\d{1,4}(?:;\d{0,4})*)?[\dA-PR-TZcf-ntqry=><~]))/g;

const stripAnsi = (text: string): string =>
  text.replace(ESCAPES, "").replace(/\r\n?/g, "\n");

export function linesOf(text: string): string[] {
  const lines = stripAnsi(text).split("\n");
  while (lines.length > 0 && lines[lines.length - 1].trim() === "") lines.pop();
  return lines;
}

export function fileLinesOf(content: string): string[] {
  const lines = content.split("\n").map((line) => line.replace(/\t/g, "  "));
  while (lines.length > 0 && lines[lines.length - 1].trim() === "") lines.pop();
  return lines;
}

export const keptLinesOf = (
  lines: readonly string[],
  max: number,
  keep: "head" | "tail",
): string[] =>
  lines.length <= max
    ? [...lines]
    : keep === "tail"
      ? lines.slice(-max)
      : lines.slice(0, max);

export const numOf = (text: string): number | null => {
  const bare = text.replace(/[,\s]/g, "");
  if (!/^[+-]?\d+(?:\.\d+)?$/.test(bare)) return null;
  const value = Number(bare);
  return Number.isFinite(value) ? value : null;
};

const SIZE_SUFFIXES: Readonly<Record<string, number>> = {
  b: 1,
  k: 1024,
  kb: 1024,
  m: 1024 * 1024,
  mb: 1024 * 1024,
  g: 1024 ** 3,
  gb: 1024 ** 3,
  t: 1024 ** 4,
  tb: 1024 ** 4,
};

export function sizeToBytesOf(text: string): number | null {
  const m = /^\s*(\d+(?:[.,]\d+)?)\s*([a-z]{1,2})?i?b?\s*$/i.exec(text.trim());
  if (m === null) return null;
  const value = Number(m[1].replace(",", "."));
  if (!Number.isFinite(value)) return null;
  const suffix = (m[2] ?? "b").toLowerCase();
  const factor = SIZE_SUFFIXES[suffix];
  return factor === undefined ? null : value * factor;
}

export function sizeOf(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return "";
  if (bytes < 1024) return `${String(Math.round(bytes))} B`;
  const units = ["KB", "MB", "GB", "TB"];
  let value = bytes / 1024;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  return `${value >= 10 ? Math.round(value) : Math.round(value * 10) / 10} ${units[unit]}`;
}

export const isMarkdownPath = (path: string): boolean =>
  /\.(?:md|markdown|mdx)$/i.test(path);

export const isGlob = (word: string): boolean => /[*?{}[$]/.test(word);

export const basenameOf = (program: string): string => {
  const bare = program.replace(/^['"]|['"]$/g, "");
  const slash = bare.lastIndexOf("/");
  return slash < 0 ? bare : bare.slice(slash + 1);
};

export function tokensOf(line: string): string[] {
  const out: string[] = [];
  let current = "";
  let quote: string | null = null;
  let started = false;
  for (let i = 0; i < line.length; i += 1) {
    const char = line[i] ?? "";
    if (quote !== null) {
      if (char === quote) {
        quote = null;
      } else if (char === "\\" && quote === '"' && line[i + 1] !== undefined) {
        i += 1;
        current += line[i];
      } else current += char;
      continue;
    }
    if (char === "'" || char === '"') {
      quote = char;
      started = true;
      continue;
    }
    if (char === "\\" && line[i + 1] !== undefined) {
      i += 1;
      current += line[i];
      started = true;
      continue;
    }
    if (/\s/.test(char)) {
      if (started) {
        out.push(current);
        current = "";
        started = false;
      }
      continue;
    }
    current += char;
    started = true;
  }
  if (started) out.push(current);
  return out;
}
