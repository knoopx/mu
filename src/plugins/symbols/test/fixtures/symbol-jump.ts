import type { TranscriptItem } from "../../../core/lib/agent/transcriptState";
import { SYMBOLS_FIND_TOOL, SYMBOLS_REFERENCES_TOOL } from "../../constants";
import type { SymbolsFindDetails, SymbolsReferencesDetails } from "../../types";
import {
  blocks,
  counted,
  partsLine,
  statusTable,
  tableOf,
} from "../../../core/lib/agent/toolText";
import {
  answer,
  ran,
  usage,
  userTurn,
} from "../../../../../test/fixtures/turn";

export const SYMBOL_JUMP_ANSWER =
  "`pickComposerRow` is declared at `src/plugins/core/lib/composer/panelActions.ts:159` and reached from two files: `src/plugins/core/hooks/useChatComposer.ts`, which imports it at line 20 and calls it at line 224, and `test/stage/composer.tsx`, which drives a pick at line 255. Nothing outside core imports it, so its signature is yours to change — the one production call site is the composer hook, and the stage copy moves with it.";

const FOUND: SymbolsFindDetails = {
  status: "ok",
  error: "",
  name: "pickComposerRow",
  kind: "",
  file_filter: "",
  files: 1,
  definitions: 1,
  ambiguous: false,
  rows: [
    {
      kind: "function",
      name: "pickComposerRow",
      file: "src/plugins/core/lib/composer/panelActions.ts",
      at: 159,
      parent: "",
      exported: true,
      files_touching: 2,
      signature: "export function pickComposerRow(",
    },
  ],
  omitted: 0,
  indexed_files: 1_594,
  languages: ["tsx", "typescript"],
  skipped: 1,
  truncated: false,
  elapsed_ms: 2_342,
};

const REFERENCED: SymbolsReferencesDetails = {
  status: "ok",
  error: "",
  name: "pickComposerRow",
  file: "src/plugins/core/lib/composer/panelActions.ts",
  declared_in: "src/plugins/core/lib/composer/panelActions.ts",
  declared_at: 159,
  declared_kind: "function",
  scope: "src",
  sites: 5,
  files: 3,
  fan_in: 2,
  fan_out: 2,
  rows: [
    {
      file: "src/plugins/core/lib/composer/panelActions.ts",
      sites: 1,
      first: 159,
      roles: "declaration",
      through: "bare",
    },
    {
      file: "src/plugins/core/hooks/useChatComposer.ts",
      sites: 2,
      first: 20,
      roles: "import, call",
      through: "import",
    },
    {
      file: "test/stage/composer.tsx",
      sites: 2,
      first: 30,
      roles: "import, call",
      through: "import",
    },
  ],
  omitted: 0,
  indexed_files: 1_594,
  candidates: 3,
  elapsed_ms: 2_342,
};

export const SYMBOL_JUMP_ITEMS: TranscriptItem[] = [
  userTurn(
    "u-symbols",
    "before I touch `pickComposerRow` — who actually calls it, and does anything outside core reach it? I do not want a grep of the string, I want the uses",
    0,
  ),
  ran(
    "c-symbol-find",
    SYMBOLS_FIND_TOOL,
    { name: "pickComposerRow" },
    blocks(
      statusTable({
        name: "pickComposerRow",
        kind: "any",
        scope: "project",
        indexed: "781 files",
        found: "1",
      }),
      tableOf(
        FOUND.rows.map((row) => ({
          kind: row.kind,
          name: row.name,
          file: row.file,
          line: String(row.at),
          reach: String(row.files_touching),
          signature: row.signature,
        })),
      ),
      partsLine(
        `${counted(1, "definition")} of ${counted(1, "file")}`,
        "1,594 files · 27,906 definitions · tsx typescript",
      ),
    ),
    2_342,
    { details: FOUND },
  ),
  ran(
    "c-symbol-refs",
    SYMBOLS_REFERENCES_TOOL,
    { name: "pickComposerRow", scope: "src" },
    blocks(
      statusTable({
        name: "pickComposerRow",
        declared: "src/plugins/core/lib/composer/panelActions.ts:159 function",
        scope: "src",
        indexed: "1,594 files",
        sites: "5",
      }),
      tableOf(
        REFERENCED.rows.map((row) => ({
          file: row.file,
          sites: String(row.sites),
          first: String(row.first),
          kinds: row.roles,
          through: row.through,
        })),
      ),
      partsLine(
        `${counted(5, "site")} in ${counted(3, "file")}`,
        "fan-in 2 · fan-out 2",
      ),
    ),
    2_342,
    { details: REFERENCED },
  ),
  {
    ...answer(
      "a-symbols",
      [
        SYMBOL_JUMP_ANSWER,
        "",
        "The list above the composer is the same read: type the name and it ranks every definition the project holds, with how many files reach each one. Picking a row asks for its lines.",
      ].join("\n"),
      {
        reasoning:
          "The person asked for uses rather than mentions, so the answer counts sites the parser confirmed and says which of them are tests.",
      },
    ),
    usage: usage(8_400, 380, 0, 0, 1),
  },
];
