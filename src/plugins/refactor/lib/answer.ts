import { MAX_HELD_ROWS, MAX_SKIPPED_ROWS } from "../constants";
import type {
  DropImportsDetails,
  ExtractDetails,
  FixImportsDetails,
  RefactorNoteRow,
  RefactorFileRow,
  RefactorSkippedRow,
  RenameDetails,
} from "../types";

const ANSWER_FILES = 14;

const fileLine = (row: RefactorFileRow): string =>
  `- ${row.file}${row.note === "" ? "" : ` — ${row.note}`}${
    row.sites > 0 ? ` (${String(row.sites)})` : ""
  }`;

const noteLine = (note: RefactorNoteRow): string =>
  `- ${note.file}${note.at > 0 ? `:${String(note.at)}` : ""} — ${note.why}`;

const skipLine = (skip: RefactorSkippedRow): string =>
  `- ${skip.file} — ${skip.why}`;

const cutOf = (total: number, shown: number): string[] =>
  total > shown ? [`… ${String(total - shown)} more, in the row`] : [];

const refusalOf = (error: string, notes: readonly RefactorNoteRow[]): string =>
  [
    `Not done: ${error}`,
    ...(notes.length === 0
      ? []
      : [
          "",
          "where it stands:",
          ...notes.slice(0, MAX_HELD_ROWS).map(noteLine),
        ]),
  ].join("\n");

const writtenOf = (
  head: string,
  rows: readonly RefactorFileRow[],
  paths: readonly string[],
): string[] => {
  const shown = rows.slice(0, ANSWER_FILES);
  const rest = paths.length - shown.length;
  return [
    head,
    ...shown.map(fileLine),
    ...(rest > 0
      ? [
          `… ${String(rest)} more ${rest === 1 ? "file" : "files"}, listed in the row`,
        ]
      : []),
  ];
};

const cautionsOf = (
  notes: readonly RefactorNoteRow[],
  skipped: readonly RefactorSkippedRow[],
): string[] => {
  const held = notes.slice(0, MAX_HELD_ROWS);
  const unread = skipped.slice(0, MAX_SKIPPED_ROWS);
  return [
    ...(held.length === 0
      ? []
      : [
          "",
          "left alone, and why:",
          ...held.map(noteLine),
          ...cutOf(notes.length, held.length),
        ]),
    ...(unread.length === 0
      ? []
      : [
          "",
          "files this call could not read:",
          ...unread.map(skipLine),
          ...cutOf(skipped.length, unread.length),
        ]),
  ];
};

const previewLine = (next: string): string[] => [
  "",
  `Nothing was written: this was a look-ahead. The same call without \`preview\` ${next}.`,
];

export function renameAnswerOf(figure: RenameDetails): string {
  if (figure.status === "refused") return refusalOf(figure.error, figure.notes);

  const where = figure.scope === "" ? "" : ` — ${figure.scope}`;
  const head =
    figure.status === "preview"
      ? `\`${figure.name}\` would become \`${figure.to}\` in ${String(figure.files)} ${
          figure.files === 1 ? "file" : "files"
        }${where}.`
      : `\`${figure.name}\` is \`${figure.to}\` now, in ${String(figure.files)} ${
          figure.files === 1 ? "file" : "files"
        }${where}.`;

  if (figure.files === 0)
    return [
      `\`${figure.name}\` is spelled in the files this read opens, and every spelling was held back.`,
      ...cautionsOf(figure.notes, figure.skipped),
    ].join("\n");

  return [
    ...writtenOf(head, figure.rows, figure.paths),
    ...(figure.members
      ? [
          "",
          "Member spellings were rewritten with no type check behind them: every `.name`, `name:` and `name()` the read saw, in every file it read.",
        ]
      : []),
    ...cautionsOf(figure.notes, figure.skipped),
    ...(figure.status === "preview" ? previewLine("does the rewrite") : []),
  ].join("\n");
}

export function extractAnswerOf(figure: ExtractDetails): string {
  if (figure.status === "refused") return refusalOf(figure.error, figure.notes);

  const head =
    figure.status === "preview"
      ? `\`${figure.name}\` would move out of ${figure.declared_in} into ${figure.into}.`
      : `\`${figure.name}\` moved out of ${figure.declared_in} into ${figure.into}.`;

  return [
    ...writtenOf(head, figure.rows, figure.paths),
    ...(figure.carries.length === 0
      ? []
      : [
          "",
          `${figure.carries.map((one) => `\`${one}\``).join(", ")} came with it: the new file imports ${
            figure.carries.length === 1 ? "it" : "them"
          } from where the old file did.`,
        ]),
    ...cautionsOf(figure.notes, figure.skipped),
    ...(figure.status === "preview" ? previewLine("makes the move") : []),
  ].join("\n");
}

export function dropImportsAnswerOf(figure: DropImportsDetails): string {
  if (figure.status === "refused") return refusalOf(figure.error, figure.notes);

  if (figure.files === 0)
    return [
      "Every import binding this sweep read is spelled again in its own file, so none of them is unused.",
      'A name used only in a type, a decorator or a re-export still counts as used here, and a bare `import "./x"` is never touched.',
      ...cautionsOf(figure.notes, figure.skipped),
    ].join("\n");

  const head =
    figure.status === "preview"
      ? `${String(figure.bindings)} unused ${figure.bindings === 1 ? "import binding" : "import bindings"} would go out of ${String(figure.files)} ${figure.files === 1 ? "file" : "files"}.`
      : `${String(figure.bindings)} unused ${figure.bindings === 1 ? "import binding" : "import bindings"} went out of ${String(figure.files)} ${figure.files === 1 ? "file" : "files"}.`;

  return [
    ...writtenOf(head, figure.rows, figure.paths),
    ...cautionsOf(figure.notes, figure.skipped),
    ...(figure.status === "preview" ? previewLine("removes them") : []),
  ].join("\n");
}

export function fixImportsAnswerOf(figure: FixImportsDetails): string {
  if (figure.status === "refused") return refusalOf(figure.error, figure.notes);

  if (figure.files === 0)
    return [
      "Every relative import path in the files this sweep read reaches a file that is there.",
      "A path that leads nowhere and matches nothing in the project is named below rather than guessed at.",
      ...cautionsOf(figure.notes, figure.skipped),
    ].join("\n");

  const head =
    figure.status === "preview"
      ? `${String(figure.specifiers)} ${figure.specifiers === 1 ? "path" : "paths"} would point at the file that carries the name they ask for.`
      : `${String(figure.specifiers)} ${figure.specifiers === 1 ? "path" : "paths"} now point at the file that carries the name they ask for.`;

  return [
    ...writtenOf(head, figure.rows, figure.paths),
    ...cautionsOf(figure.notes, figure.skipped),
    ...(figure.status === "preview" ? previewLine("rewrites them") : []),
  ].join("\n");
}
