import { TOOLSET_LIST_TOOL } from "../../src/plugins/toolsets/constants";
import { listAnswerOf } from "../../src/plugins/toolsets/lib/answer";
import { listOf } from "../../src/plugins/toolsets/lib/list";
import type {
  ToolsetRecord,
  ToolsetSource,
} from "../../src/plugins/toolsets/types";
import { toolCallFixture, type ToolFixture } from "./tool";

const group = (
  name: string,
  summary: string,
  size: number,
  tools: [string, string][],
): ToolsetRecord => ({
  name,
  summary,
  size,
  tools: tools.map(([tool, what]) => ({ name: tool, summary: what })),
});

const RECORDS: ToolsetRecord[] = [
  group("memory", "remember what this project durably knows", 6120, [
    ["memory-search", "find a record by its words"],
    ["memory-get", "read one record whole"],
    ["memory-add", "keep what this project durably knows"],
    ["memory-update", "change a record, naming the version read"],
  ]),
  group("vcs", "work the jj working copy through its change log", 11336, [
    ["vcs-log", "list the stack of changes"],
    ["vcs-file-diff", "diff one file between two revisions"],
    ["vcs-file-split", "split one change into coherent commits"],
    ["vcs-oplog", "read what was done to the repository"],
  ]),
  group("symbols", "find a definition and everywhere it is used", 9044, [
    ["symbols-outline", "list what one file defines"],
    ["symbols-find", "rank every definition of a name"],
    ["symbols-references", "list every file that uses a name"],
    ["symbols-dependencies", "say what reaches a file and what it reaches"],
  ]),
  group("web", "search the open web and read the page that answers", 5310, [
    ["web-search", "ranked titles, URLs and snippets"],
    ["web-fetch", "read a page and return its text"],
    ["web-news", "headlines with the outlet and the age"],
  ]),
  group("browser", "read and drive the browser that is really open", 7402, [
    ["browser-tabs", "the tabs and the window each stands in"],
    ["browser-history", "what was visited, and how often"],
    ["browser-open", "open a page in a tab"],
  ]),
  group("github", "read a repository that is not this folder", 12870, [
    ["github-repo", "stars, licence, default branch, last push"],
    ["github-pr", "a pull request with its changed files"],
    ["github-file", "one file at a branch, tag or commit"],
    ["github-search", "repositories, code, issues and users"],
  ]),
  group("maps", "draw a map and read a KML, GPX or GeoJSON", 8233, [
    ["maps-show", "draw a place at a zoom"],
    ["maps-read", "load a map file by its content"],
    ["maps-write", "save the map back out"],
  ]),
  group("markdown", "keep a document in the pane and show it as a page", 3410, [
    ["markdown-write", "write the whole document"],
    ["markdown-edit", "edit one place in it"],
  ]),
  group("mermaid", "draw a diagram and work one in the pane", 6180, [
    ["mermaid-render", "draw the source and say what it says"],
    ["mermaid-edit", "change one place in the source"],
  ]),
  group("kanban", "work one board in the pane", 5244, [
    ["kanban-load", "read a board from a file"],
    ["kanban-write", "write the board from text"],
    ["kanban-update", "move a card, or refuse the move"],
  ]),
  group("planning", "set the week on the pane and keep the agenda", 4180, [
    ["planning-week", "the week the pane shows"],
    ["planning-agenda", "the days that held work"],
  ]),
  group("runtime", "start a program, read what it printed, stop it", 4902, [
    ["process-launch", "start a long-running program"],
    ["process-logs", "read the newest lines it printed"],
    ["process-kill", "stop the whole group it started"],
  ]),
  group("data", "run SQL over files and show the result", 3980, [
    ["duckdb-query", "run one statement and answer with rows"],
  ]),
  group("safety", "read the guardrail rules and run their suites", 6470, [
    ["guardrails-list", "the rules, armed and disarmed"],
    ["guardrails-coverage", "what each rule has stopped"],
    ["guardrails-fixtures", "the cases a rule is tested against"],
  ]),
  group("javascript", "grade a project for complexity and dead code", 7215, [
    ["code-complexity", "the functions that are hard to follow"],
    ["code-duplicates", "the blocks that appear twice"],
    ["code-dead-exports", "what nothing imports"],
  ]),
];

const sourceOf = (active: string[]): ToolsetSource => ({
  toolsets: () => [...RECORDS],
  active: () => [...active],
});

const callOf = (
  id: string,
  tool: string,
  args: Record<string, unknown>,
  figure: unknown,
  answer: string,
): ToolFixture =>
  toolCallFixture(id, tool, args, "ok", answer, { details: figure });

export const TOOLSET_LIST_ITEM: ToolFixture = (() => {
  const figure = listOf(sourceOf([]));
  return callOf(
    "call-index",
    TOOLSET_LIST_TOOL,
    {},
    figure,
    listAnswerOf(figure),
  );
})();

export const TOOLSET_INDEX_OPEN_ITEM: ToolFixture = (() => {
  const figure = listOf(sourceOf(["memory-search", "memory-add"]));
  return callOf(
    "call-index-open",
    TOOLSET_LIST_TOOL,
    {},
    figure,
    listAnswerOf(figure),
  );
})();

export const TOOLSET_ONE_GROUP_ITEM: ToolFixture = (() => {
  const source: ToolsetSource = {
    toolsets: () => [RECORDS[1]!],
    active: () => [],
  };
  const figure = listOf(source);
  return callOf(
    "call-one-group",
    TOOLSET_LIST_TOOL,
    {},
    figure,
    listAnswerOf(figure),
  );
})();

export const TOOLSET_RUN: ToolFixture[] = [
  TOOLSET_LIST_ITEM,
  TOOLSET_INDEX_OPEN_ITEM,
];
