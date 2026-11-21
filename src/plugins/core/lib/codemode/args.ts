import type { DiffToken, DiffTokenKind } from "adwaita-gpuix";

const LITERALS = new Set(["true", "false", "null", "undefined", "none", "NaN"]);

const isSpace = (char: string): boolean =>
  char === " " || char === "\t" || char === "\n" || char === "\r";

const isDigit = (char: string): boolean => char >= "0" && char <= "9";

const isNameStart = (char: string): boolean => /[A-Za-z_$]/u.test(char);

const isNameChar = (char: string): boolean => /[A-Za-z0-9_$]/u.test(char);

const namesAKey = (text: string, at: number): boolean => {
  let i = at;
  while (i < text.length && isSpace(text[i] as string)) i++;
  return text[i] === ":";
};

const digitsTo = (text: string, from: number): number => {
  let end = from;
  while (end < text.length && isDigit(text[end] as string)) end++;
  return end;
};

const stringEndOf = (text: string, at: number): number => {
  const quote = text[at] as string;
  let end = at + 1;

  while (end < text.length) {
    const next = text[end] as string;
    if (next === "\\") {
      end += 2;
      continue;
    }
    if (next === quote) {
      end += 1;
      break;
    }
    end += 1;
  }

  return end;
};

const quotedKindOf = (text: string, at: number, end: number): DiffTokenKind =>
  text[at] === '"' && namesAKey(text, end) ? "property" : "string";

const nameEndOf = (text: string, at: number): number => {
  let end = at;
  while (end < text.length && isNameChar(text[end] as string)) end++;
  return end;
};

const nameKindOf = (text: string, at: number, end: number): DiffTokenKind => {
  if (namesAKey(text, end)) return "property";
  return LITERALS.has(text.slice(at, end)) ? "constant" : "plain";
};

const startsANumber = (text: string, at: number): boolean => {
  const char = text[at] as string;
  return isDigit(char) || (char === "-" && isDigit(text[at + 1] ?? ""));
};

const exponentTo = (text: string, end: number): number => {
  if (text[end] !== "e" && text[end] !== "E") return end;

  const sign = text[end + 1];
  const digits = sign === "+" || sign === "-" ? end + 2 : end + 1;
  return isDigit(text[digits] ?? "") ? digitsTo(text, digits + 1) : end;
};

const fractionTo = (text: string, end: number): number =>
  text[end] === "." && isDigit(text[end + 1] ?? "")
    ? digitsTo(text, end + 2)
    : end;

const numberEndOf = (text: string, at: number): number => {
  const past = text[at] === "-" ? at + 2 : at + 1;
  return exponentTo(text, fractionTo(text, digitsTo(text, past)));
};

interface RunWriter {
  runs: DiffToken[];

  token: (text: string, at: number, end: number, kind: DiffTokenKind) => void;

  plain: (char: string) => void;

  done: () => void;
}

const newWriter = (): RunWriter => {
  const runs: DiffToken[] = [];
  let held = "";

  const push = (text: string, kind: DiffTokenKind): void => {
    if (text === "") return;
    const last = runs[runs.length - 1];
    if (last !== undefined && last.kind === kind) last.text += text;
    else runs.push({ text, kind });
  };

  const flush = (): void => {
    push(held, "plain");
    held = "";
  };

  return {
    runs,

    token: (text, at, end, kind) => {
      flush();
      push(text.slice(at, end), kind);
    },

    plain: (char) => {
      held += char;
    },

    done: flush,
  };
};

export function codemodeArgsOf(args: string): DiffToken[] {
  const writer = newWriter();
  let at = 0;

  while (at < args.length) {
    const char = args[at] as string;

    if (char === '"' || char === "'") {
      const end = stringEndOf(args, at);
      writer.token(args, at, end, quotedKindOf(args, at, end));
      at = end;
      continue;
    }

    if (isNameStart(char)) {
      const end = nameEndOf(args, at);
      writer.token(args, at, end, nameKindOf(args, at, end));
      at = end;
      continue;
    }

    if (startsANumber(args, at)) {
      const end = numberEndOf(args, at);
      writer.token(args, at, end, "number");
      at = end;
      continue;
    }

    writer.plain(char);
    at += 1;
  }

  writer.done();
  return writer.runs;
}
