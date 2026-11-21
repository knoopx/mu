import { MAX_TODO_CHARS } from "../constants";
import type { TodoEntry } from "../types";

const DASH = "-";

const BOX = /^\[([ xX])\]\s*(.*)$/;

// Next to the bullet, the file can carry the annotation a code comment uses for
// a wanted change: `TODO:`, `FIX:`, `FIXME:`, `HACK:`, `XXX:`, each standing
// behind the comment glyphs the file's language spells its comments with. The
// word names the kind of the todo, so a fix reads as a fix.
export const MARK_WORDS: readonly string[] = [
  "TODO",
  "FIXME",
  "FIX",
  "HACK",
  "XXX",
];

// Any run of the comment glyphs a language spells its comments with may stand in
// front of the word: `//`, `#`, `--`, `;`, `%`, `/*`, `*`, `*/`, and markdown's
// quote. The colon is what makes the word an annotation, so prose that merely
// says "todo" stays prose.
const COMMENT = "(?:(?://|/\\*|\\*/|#|--|;|%|\\*)\\s*)*";
const MARK_LINE = new RegExp(
  `^\\s*${COMMENT}\\s*(${MARK_WORDS.join("|")})\\s*:\\s*(\\S.*)$`,
);

interface TodoLine {
  text: string;
  done: boolean;
  mark: string;
}

// One line's todo: the bullet with its optional box, or the annotation, or
// nothing. A rule written as dashes, and a bare dash, are not todos.
const todoOfLine = (line: string): TodoLine | undefined => {
  // The annotation is read first, so a comment written with a language's own
  // double dash — `-- FIX: …` — is the annotation, and not a bullet's body.
  const mark = MARK_LINE.exec(line);
  if (mark !== null)
    return {
      text: (mark[2] ?? "").trim(),
      done: false,
      mark: (mark[1] ?? "").toUpperCase(),
    };

  const opened = line.trimStart();

  if (opened.startsWith(DASH)) {
    const body = opened.slice(1).trim();
    if (body === "" || /^-+$/.test(body)) return undefined;

    const box = BOX.exec(body);
    const words = box === null ? body : (box[2] ?? "").trim();
    const inner = MARK_LINE.exec(words);
    return {
      text: inner === null ? words : (inner[2] ?? "").trim(),
      done: box !== null && box[1] !== " ",
      mark: inner === null ? "" : (inner[1] ?? "").toUpperCase(),
    };
  }

  return undefined;
};

// A line is a todo when it opens with a bullet and says something after it, or
// when it opens with one of the annotations.
export const isTodoLine = (line: string): boolean =>
  todoOfLine(line) !== undefined;

export const todosOf = (text: string): TodoEntry[] => {
  const lines = text.split("\n");
  // The line number is the todo's id: it is what a drop names back.
  const found: TodoEntry[] = [];
  for (let at = 0; at < lines.length; at++) {
    const one = todoOfLine(lines[at] ?? "");
    if (one === undefined) continue;
    found.push({ line: at, ...one });
  }
  return found;
};

export interface TodoText {
  text: string;
  error: string;
}

// What a caller typed becomes one line's words: no dash, no run of spaces, and
// the whole line on show, because the line is what the panel writes.
export const todoTextOf = (input: string): TodoText => {
  const words = input.trim().replace(/\s+/g, " ");
  const body = words.startsWith(DASH) ? words.slice(1).trim() : words;

  if (body === "") return { text: "", error: "the todo has no words" };
  if (/^-+$/.test(body))
    return { text: "", error: "a line of dashes is a rule, not a todo" };
  if (body.length > MAX_TODO_CHARS)
    return {
      text: "",
      error: `a todo is at most ${String(MAX_TODO_CHARS)} characters — this one is ${String(body.length)}`,
    };

  return { text: body, error: "" };
};

// An annotation the caller typed keeps its own shape, so a `FIX:` line goes into
// the file as an annotation and still reads as one.
export const isAnnotation = (text: string): boolean => MARK_LINE.test(text);

// The new line goes under the last todo, so a sectioned file keeps its sections
// and a plain file just grows.
export function addedTextOf(text: string, todo: string): string {
  const line = isAnnotation(todo) ? todo : `${DASH} ${todo}`;
  if (text.trim() === "") return `${line}\n`;

  const body = text.replace(/\s+$/, "");
  const lines = body.split("\n");
  const last = todosOf(body).at(-1);
  if (last === undefined) return `${lines.join("\n")}\n${line}\n`;

  lines.splice(last.line + 1, 0, line);
  return `${lines.join("\n")}\n`;
}

export function droppedTextOf(text: string, line: number): string {
  const lines = text.split("\n");
  if (line < 0 || line >= lines.length) return text;
  lines.splice(line, 1);
  return lines.join("\n");
}
