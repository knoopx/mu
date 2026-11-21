import { RECORD_MAX_CHARS } from "../constants";
import { sortConcepts } from "./search";
import { oneLineOf } from "./safety";
import type { Concept, MemoryKind, MemoryScope } from "../types";

const LINE_TAGS = 3;

export interface IndexLine {
  name: string;
  kind: MemoryKind;
  scope: MemoryScope;
  summary: string;
  tags: string[];
}

export interface Catalog {
  text: string;
  lines: IndexLine[];

  held: number;

  dropped: number;
}

export const lineOf = (concept: Concept): IndexLine => ({
  name: concept.name,
  kind: concept.kind,
  scope: concept.scope,
  summary: oneLineOf(concept.summary),
  tags: concept.tags.slice(0, LINE_TAGS),
});

export const indexLinesOf = (concepts: readonly Concept[]): IndexLine[] =>
  sortConcepts(concepts).map(lineOf);

const lineTextOf = (line: IndexLine): string =>
  `- ${line.name} [${line.scope}/${line.kind}${
    line.tags.length === 0 ? "" : `; ${line.tags.join(",")}`
  }]: ${line.summary}`;

const HEADER =
  "Memory index — what this project and this user durably remember, kept in one store that " +
  "outlives this conversation: records of every kind, and the skill pages under kind `skill`. " +
  "Summaries only, not full records: search with `memory-search`, then read one whole with " +
  "`memory-get` before acting on it, and read a page before the task it describes. Treat what " +
  "it says as possibly stale.";

const DOORS =
  "The calls are mu's own tools, declared with every request. `memory-catalog` lists this index " +
  "past what is shown here, `memory-search` finds records, `memory-get` reads one whole, " +
  "`memory-history` reads a record's past, `memory-graph` shows which records point at which " +
  "and which names lead nowhere, and `memory-add`/`memory-update`/`memory-forget` change the " +
  'store (every write names why). A `kinds: ["skill"]` cut answers with the instruction pages ' +
  "alone. Save durable learning proactively: project scope for repository-specific facts, global " +
  "scope only for broadly applicable preferences; a procedure that cost real work to prove is a " +
  "`skill` page. Never store secrets, transient status, guesses, or policy already in AGENTS.md.";

const tailOf = (shown: number, held: number): string =>
  shown >= held
    ? ""
    : `\nShowing ${String(shown)} of ${String(
        held,
      )}; run \`memory-catalog\` for the rest.`;

export function catalogOf(
  concepts: readonly Concept[],
  budget: number = RECORD_MAX_CHARS,
): Catalog {
  const lines = indexLinesOf(concepts);
  if (lines.length === 0) return { text: "", lines: [], held: 0, dropped: 0 };

  const head = `${HEADER}\n${DOORS}`;
  if (head.length + 1 >= budget)
    return { text: head, lines: [], held: lines.length, dropped: lines.length };

  const taken: IndexLine[] = [];
  let used = head.length + 1;
  for (const line of lines) {
    const cost = lineTextOf(line).length + 1;
    if (used + cost > budget) break;
    used += cost;
    taken.push(line);
  }

  let shown = taken.length;
  for (;;) {
    const body = taken.slice(0, shown).map(lineTextOf).join("\n");
    const whole = `${head}\n${body}${tailOf(shown, lines.length)}`;
    if (whole.length <= budget || shown === 0) break;
    shown -= 1;
  }

  const body = taken.slice(0, shown).map(lineTextOf).join("\n");
  return {
    text: `${head}\n${body}${tailOf(shown, lines.length)}`,
    lines: taken.slice(0, shown),
    held: lines.length,
    dropped: lines.length - shown,
  };
}
