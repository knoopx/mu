import { MAX_ERROR_LINES } from "../lenses/budgets";
import type {
  RunTally,
  TestCase,
  TestFile,
  TestRun,
  TestVerdict,
} from "./types";

export const emptyTally = (): RunTally => ({
  passed: 0,
  failed: 0,
  skipped: 0,
  suites: 0,
  duration: "",
  suitesFailed: 0,
  declared: null,
});

export const verdictOf = (
  word: string | undefined,
  table: Readonly<Record<string, TestVerdict | null>>,
): TestVerdict | null => (word === undefined ? null : (table[word] ?? null));

export const DURATION_TAIL =
  /\s*(?:\[)?\d+(?:[.,]\d+)?\s?(?:ms|µs|us|s|seconds?)\]?$/;

export const nameOnly = (text: string): string =>
  text.replace(DURATION_TAIL, "").trim();

const PAIRS =
  /(\d+)\s+(failed|passed|skipped|todo|flaky|x|ignored|cancelled)\b/g;

export function tallyPairs(line: string, tally: RunTally): void {
  for (const pair of line.matchAll(PAIRS)) {
    const value = Number((pair[1] ?? "").replace(/[,\s]/g, ""));
    const word = (pair[2] ?? "").toLowerCase();
    if (!Number.isFinite(value)) continue;
    if (word === "failed") tally.failed += value;
    else if (word === "passed") tally.passed += value;
    else tally.skipped += value;
  }
}

export const failedCountOf = (body: string): number => {
  const found = /(\d+)\s+failed/.exec(body);
  if (found === null) return 0;
  const value = Number(found[1] ?? "");
  return Number.isFinite(value) ? value : 0;
};

export const statedTotalOf = (text: string): number | null => {
  const found = /\((\d+)\)/.exec(text);
  if (found === null) return null;
  const value = Number(found[1] ?? "");
  return Number.isFinite(value) ? value : null;
};

export const suiteNameOf = (path: string): string => {
  const bare = path.trim().replace(/^['"`]|['"`]$/g, "");
  return bare === "" ? "" : bare;
};

export class SuiteBook {
  private readonly list: TestFile[] = [];
  private readonly index = new Map<string, TestFile>();
  private open: TestFile | null = null;

  suite(name: string): TestFile {
    const key = suiteNameOf(name);
    const found = this.index.get(key);
    if (found !== undefined) {
      this.open = found;
      return found;
    }
    const opened: TestFile = { name: key, total: 0, failed: 0, tests: [] };
    this.list.push(opened);
    this.index.set(key, opened);
    this.open = opened;
    return opened;
  }

  current(): TestFile {
    return this.open ?? this.suite("");
  }

  name(
    suite: TestFile,
    test: string,
    status: TestVerdict,
    error = "",
  ): TestCase {
    const named: TestCase = { name: test.trim(), status, error };
    suite.tests.push(named);
    if (status === "failed") suite.failed += 1;
    if (suite.total < suite.tests.length) suite.total = suite.tests.length;
    return named;
  }

  get all(): readonly TestFile[] {
    return this.list;
  }

  get failed(): number {
    return this.list.reduce((total, suite) => total + suite.failed, 0);
  }

  find(name: string): TestCase | null {
    const wanted = name.trim().toLowerCase();
    if (wanted === "") return null;
    let loose: TestCase | null = null;
    for (const suite of this.list) {
      for (const test of suite.tests) {
        const got = test.name.toLowerCase();
        if (got === wanted) return test;
        if (loose === null && (got.endsWith(wanted) || wanted.endsWith(got)))
          loose = test;
      }
    }
    return loose;
  }
}

export const RAISED_AT =
  /^\s*(?:at\s+|\u276f\s+|\^\s*)?\S[^\n]*?:\d+(?::\d+)?\)?\s*$/;

export const errorTextOf = (lines: readonly string[], max: number): string => {
  const body = lines
    .map((line) => line.replace(/\s+$/, ""))
    .filter((line, index) => line.trim() !== "" || index > 0);
  while (body.length > 0 && (body[0] ?? "").trim() === "") body.shift();
  while (body.length > 0 && (body[body.length - 1] ?? "").trim() === "")
    body.pop();
  if (body.length <= max) return body.join("\n");

  const head = body.slice(0, Math.max(1, max - 1));
  const place = body
    .slice(max - 1)
    .filter((line) => RAISED_AT.test(line))
    .slice(-1);
  return [...head, ...place].join("\n");
};

export interface RunBlock {
  id: string;
  body: string[];
}

export const openBlock = (head: RegExpExecArray): RunBlock => ({
  id: (head.groups?.id ?? "").trim(),
  body: [],
});

export function blockBodyOf(
  lines: readonly string[],
  from: number,
  ends: (line: string) => boolean,
  skips: (line: string) => boolean = () => false,
): { body: string[]; end: number } {
  const body: string[] = [];
  let index = from;
  for (; index < lines.length; index += 1) {
    const line = lines[index] ?? "";
    if (ends(line)) break;
    if (!skips(line)) body.push(line);
  }
  return { body, end: index };
}

export interface BlockAddress {
  find: string;

  suite: string | null;

  test: string;
}

export function closeBlock(
  book: SuiteBook,
  text: string,
  at: BlockAddress,
): void {
  const named = book.find(at.find);
  if (named !== null) {
    if (named.error === "") named.error = text;
    return;
  }
  if (at.test === "") return;
  book.name(
    at.suite === null ? book.current() : book.suite(at.suite),
    at.test,
    "failed",
    text,
  );
}

export interface BlockGrammar {
  head: RegExp;

  ends: (line: string) => boolean;

  where: (id: string) => BlockAddress;

  skips?: (line: string) => boolean;
}

export function readBlock(
  lines: readonly string[],
  index: number,
  book: SuiteBook,
  at: BlockGrammar,
): { consumed: number; next: number } | null {
  const head = at.head.exec(lines[index] ?? "");
  if (head === null) return null;
  const block = openBlock(head);
  const body = blockBodyOf(
    lines,
    index + 1,
    at.ends,
    at.skips ?? (() => false),
  );
  closeBlock(book, errorTextOf(body.body, MAX_ERROR_LINES), at.where(block.id));
  return { consumed: body.end, next: body.end - 1 };
}

export const namePartsOf = (id: string, seps: RegExp): string[] =>
  id
    .split(seps)
    .map((part) => part.trim())
    .filter((part) => part !== "");

export interface SummaryRule {
  line: RegExp;

  read: (body: string, tally: RunTally) => void;
}

export const inSummary = (
  line: string,
  rules: readonly SummaryRule[],
): boolean => rules.some((rule) => rule.line.test(line));

export type TotalOf = (body: string) => number | null;

export const testsRule = (line: RegExp, totalOf: TotalOf): SummaryRule => ({
  line,
  read: (body, tally) => {
    const total = totalOf(body);
    if (total !== null) tally.declared = total;
    tallyPairs(body, tally);
  },
});

export const filesRule = (line: RegExp, totalOf: TotalOf): SummaryRule => ({
  line,
  read: (body, tally) => {
    const total = totalOf(body);
    if (total !== null) tally.suites = total;
    tally.suitesFailed = failedCountOf(body);
  },
});

export const pairsRule = (line: RegExp): SummaryRule => ({
  line,
  read: (body, tally) => tallyPairs(body, tally),
});

export const durationRule = (line: RegExp): SummaryRule => ({
  line,
  read: (body, tally) => setDuration(tally, body),
});

export function readSummary(
  line: string,
  rules: readonly SummaryRule[],
  tally: RunTally,
): void {
  for (const rule of rules) {
    const found = rule.line.exec(line);
    if (found !== null) rule.read(found.groups?.body ?? found[1] ?? "", tally);
  }
}

export const setDuration = (tally: RunTally, value: string): void => {
  const figure = value.trim();
  if (figure !== "" && tally.duration === "") tally.duration = figure;
};

export const runReadOf = (
  id: string,
  tally: RunTally,
  book: SuiteBook,
  consumed: number,
  stated: boolean,
): TestRun => ({ id, tally, suites: [...book.all], consumed, stated });

export class RunWalk {
  readonly tally = emptyTally();
  readonly book = new SuiteBook();

  consumed = 0;

  stated = false;

  blockAt(
    lines: readonly string[],
    index: number,
    blocks: BlockGrammar,
    counts = true,
  ): number {
    const block = readBlock(lines, index, this.book, blocks);
    if (block === null) return -1;
    if (counts) this.consumed = block.consumed;
    return block.next;
  }

  readOf(id: string): TestRun {
    return runReadOf(id, this.tally, this.book, this.consumed, this.stated);
  }

  /** A rule read this line: the walk starts again past it. */
  take(at: number, move: WalkMove = "on"): WalkMove {
    this.consumed = at + 1;
    return move;
  }

  nameStep(
    line: string,
    at: number,
    pattern: RegExp,
    marks: Readonly<Record<string, TestVerdict | null>>,
  ): boolean {
    const hit = pattern.exec(line);
    if (hit === null) return false;
    const status = verdictOf(hit.groups?.mark, marks);
    if (status !== null)
      this.book.name(
        this.book.current(),
        nameOnly(hit.groups?.name ?? ""),
        status,
      );
    this.consumed = at + 1;
    return true;
  }

  over(
    lines: readonly string[],
    visit: (line: string, index: number) => WalkMove,
  ): void {
    for (let index = 0; index < lines.length; index += 1) {
      const move = visit(lines[index] ?? "", index);
      if (move === "stop") return;
      if (typeof move === "number") index = move;
    }
  }

  finishOf(
    id: string,
    need: "stated" | "consumed",
    figures = true,
  ): TestRun | null {
    if (need === "stated" ? !this.stated : this.consumed === 0) return null;
    if (figures && figuresMissing(this.tally, this.book)) return null;
    return this.readOf(id);
  }
}

export type WalkMove = "on" | "stop" | number;

export interface LineAt {
  line: string;
  index: number;
  lines: readonly string[];
}

export type LineRule = (at: LineAt) => WalkMove | null;

// A rule that speaks where the line matches, and says nothing about every
// other line: the handler is handed the match, and answers for the walk.
export const lineRule =
  (
    pattern: RegExp,
    handle: (found: RegExpExecArray, at: LineAt) => WalkMove,
  ): LineRule =>
  (at) => {
    const found = pattern.exec(at.line);
    return found === null ? null : handle(found, at);
  };

// The same, where the rule reads nothing out of the line: the pattern only says
// that this line is one of its kind.
export const markRule =
  (pattern: RegExp, handle: (at: LineAt) => WalkMove): LineRule =>
  (at) =>
    pattern.test(at.line) ? handle(at) : null;

export const walkRules = (
  walk: RunWalk,
  lines: readonly string[],
  rules: readonly LineRule[],
): void =>
  walk.over(lines, (line, index) => {
    for (const rule of rules) {
      const move = rule({ line, index, lines });
      if (move !== null) return move;
    }
    return "stop";
  });

export const figuresMissing = (tally: RunTally, book: SuiteBook): boolean =>
  tally.declared === null &&
  tally.passed + tally.failed + tally.skipped === 0 &&
  book.all.length === 0;

const RULE = "[=\\-_#\u2500\u2501\u23af]";

export const isSectionRule = (line: string): boolean =>
  new RegExp(`^\\s*(?:${RULE}{3,}|${RULE}*\\[\\d+/\\d+\\]${RULE}*)\\s*$`).test(
    line,
  );

export const isSectionBanner = (line: string): boolean =>
  new RegExp(`^\\s*${RULE}{3,}.*${RULE}{3,}\\s*$`).test(line);
