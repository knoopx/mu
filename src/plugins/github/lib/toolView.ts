import type { ToolTranscriptItem } from "../../core/lib/agent/transcriptState";
import type { ToolRowCell } from "../../core/lib/ui/toolRowPaint";
import {
  headerLineOf,
  toolPreviewLine,
  type ToolPreviewVocabulary,
} from "../../core/lib/agent/toolPreview";
import { GITHUB_COMMAND_KINDS, GITHUB_COMMAND_NAMES } from "../constants";
import { listOf, numberOf, recordOf, stringOf } from "./api/record";
import { wordsOf } from "./kinds/vocabulary";
import type {
  GithubFact,
  GithubKindWords,
  GithubState,
} from "./kinds/contract";
import type {
  GithubCall,
  GithubField,
  GithubKind,
  GithubRow,
  GithubStatus,
} from "../types";

export interface GithubToolView {
  status: GithubStatus;
  call: GithubCall;

  words: GithubKindWords;

  facts: GithubFact[];

  state: GithubState | null;

  rows: GithubRow[];

  body: string;

  note: string;

  omitted: number;
}

const KINDS: readonly string[] = [
  "repo",
  "file",
  "tree",
  "pr",
  "issue",
  "release",
  "releases",
  "commit",
  "search",
  "user",
];

const STATUSES: readonly string[] = [
  "ok",
  "empty",
  "failed",
  "unsupported",
  "binary",
];

const fieldOf = (value: unknown): GithubField | null => {
  const record = recordOf(value);
  const label = stringOf(record["label"]);
  const text = stringOf(record["value"]);
  if (label === "" || text === "") return null;
  return { label, value: text };
};

const rowOf = (value: unknown): GithubRow => {
  const record = recordOf(value);
  return {
    rank: numberOf(record["rank"]),
    name: stringOf(record["name"]),
    detail: stringOf(record["detail"]),
    state: stringOf(record["state"]),
    figure: stringOf(record["figure"]),
  };
};

function githubCallOf(details: unknown): GithubCall | null {
  if (typeof details !== "object" || details === null) return null;
  const record = recordOf(details);
  const kind = stringOf(record["kind"]);
  const status = stringOf(record["status"]);
  if (!KINDS.includes(kind) || !STATUSES.includes(status)) return null;

  const rate = recordOf(record["rate"]);
  return {
    status: status as GithubStatus,
    kind: kind as GithubKind,
    repo: stringOf(record["repo"]),
    ref: stringOf(record["ref"]),
    path: stringOf(record["path"]),
    target: stringOf(record["target"]),
    query: stringOf(record["query"]),
    fields: listOf(record["fields"])
      .map(fieldOf)
      .filter((field): field is GithubField => field !== null),
    rows: listOf(record["rows"]).map(rowOf),
    omitted: numberOf(record["omitted"]),
    body: stringOf(record["body"]),
    bodyOmitted: numberOf(record["bodyOmitted"]),
    total: numberOf(record["total"]),
    cached: record["cached"] === true,
    ms: numberOf(record["ms"]),
    rate: {
      limit: numberOf(rate["limit"]),
      remaining: numberOf(rate["remaining"]),
    },
    error: stringOf(record["error"]),
  };
}

function noteOf(call: GithubCall, words: GithubKindWords): string {
  if (call.status === "empty") return words.emptyNote(call);
  if (call.status === "ok") return "";
  return call.error;
}

export function githubToolViewOf(
  name: string,
  _args: Record<string, unknown> | undefined,
  details: unknown,
  itemStatus: string,
): GithubToolView | null {
  if (!GITHUB_COMMAND_NAMES.includes(name.toLowerCase())) return null;

  const call = githubCallOf(details);
  if (call === null) return null;

  const status: GithubStatus =
    itemStatus === "error" && call.status === "ok" ? "failed" : call.status;
  const withStatus = { ...call, status };
  const words = wordsOf(call.kind);

  return {
    status,
    call: withStatus,
    words,
    facts: words.facts(withStatus),
    state: words.state(withStatus),
    rows: withStatus.rows,
    body: call.body,
    note: noteOf(withStatus, words),
    omitted: withStatus.omitted,
  };
}

const headerTable = (
  pick: (words: GithubKindWords) => string,
): Record<string, string> =>
  Object.fromEntries(
    GITHUB_COMMAND_NAMES.map((tool) => [
      tool,
      pick(wordsOf(GITHUB_COMMAND_KINDS[tool] ?? "repo")),
    ]),
  );

const HEADER_WORDS: ToolPreviewVocabulary = {
  running: headerTable((words) => words.running),
  runningDefault: "reading GitHub",
  clean: [],
  empty: {},
  emptyDefault: "nothing found",
  stated: {},
};

function scopeOf(_tool: string, view: GithubToolView): string {
  const call = view.call;

  const named =
    call.query === ""
      ? call.path === ""
        ? call.target
        : call.path
      : `“${call.query}”`;
  const kind = call.query === "" ? "" : call.target;
  const where = call.ref === "" ? call.repo : `${call.repo}@${call.ref}`;
  const what = [named, kind].filter((part) => part !== "").join(" ");
  if (where === "") return what;
  return what === "" ? where : `${what} in ${where}`;
}

function statusWord(view: GithubToolView): string {
  if (view.status === "empty") return view.words.emptyShort;
  if (view.status === "binary") return "binary file";
  if (view.status === "unsupported") return "no answer from GitHub";
  return "";
}

export function githubChipsOf(
  item: ToolTranscriptItem,
): readonly ToolRowCell[] {
  const view = githubToolViewOf(
    item.name,
    item.args,
    item.details,
    item.status,
  );
  if (view === null) return [];
  return view.facts.map((fact) => ({ label: fact.label, value: fact.value }));
}

function headerOf(tool: string, view: GithubToolView): string {
  const scope = scopeOf(tool, view);
  const named = view.words.title(view.call);

  const head = named === "" || named === scope ? scope : `${scope} · ${named}`;
  return headerLineOf(head, [
    view.state === null ? "" : view.state.word,
    statusWord(view),
    ...view.words.headerFacts(view.call),
  ]);
}

export const githubToolPreviewOf = (item: ToolTranscriptItem): string =>
  toolPreviewLine(
    item,
    githubToolViewOf(item.name, item.args, item.details, item.status),
    HEADER_WORDS,
    headerOf,
  );
