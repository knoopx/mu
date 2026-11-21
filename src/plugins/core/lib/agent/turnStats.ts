import type { AssistantUsage, TranscriptItem } from "./transcriptState";
import { sharedPrefixOf } from "../utils/sharedPrefix";

const UP = "↑";
const DOWN = "↓";
export const DOT = "·";

const CHARS_PER_TOKEN = 4;

const LIVE_MIN_MS = 250;

export interface StatsFigures {
  input: number;

  output: number;

  cost: number;

  durMs: number;

  tpsOutput: number;

  genMs: number;
}

export interface TurnStats extends StatsFigures {
  settled: boolean;
}

export interface ConversationStats extends StatsFigures {
  turns: number;

  live: boolean;
}

export interface SessionClock {
  now: number;

  running: boolean;
}

function f1(x: number): string {
  const i = Math.round(x * 10);
  return `${Math.trunc(i / 10)}.${Math.abs(i % 10)}`;
}

function f2(x: number): string {
  const i = Math.round(x * 100);
  return `${Math.trunc(i / 100)}.${String(Math.abs(i % 100)).padStart(2, "0")}`;
}

function formatTokens(tokens: number | null | undefined): string {
  if (tokens == null) return "";
  if (tokens >= 1_000_000) return `${f1(tokens / 1_000_000)}M`;
  if (tokens >= 1_000) return `${f1(tokens / 1_000)}K`;
  return String(tokens);
}

export function formatDuration(ms: number): string {
  const clamped = Math.max(0, ms);
  const h = Math.floor(clamped / 3_600_000);
  const m = Math.floor((clamped % 3_600_000) / 60_000);
  const s = Math.floor(((clamped % 3_600_000) % 60_000) / 1000);
  if (h > 0) return `${h}h ${m}m ${s}s`;
  if (m > 0) return `${m}m ${s}s`;
  if (s < 1) return `${f2(clamped / 1000)}s`;
  return `${s}s`;
}

export function formatTokensPerSecond(output: number, genMs: number): string {
  if (genMs <= 0) return "—";
  return `${f1(output / (genMs / 1000))} tok/s`;
}

export function formatCost(total: number): string {
  return total < 0.005 ? "" : `$${f2(total)}`;
}

export function formatOutbound(tokens: number): string {
  return `${DOWN}${formatTokens(tokens)}`;
}

export function formatInboundOutbound(input: number, output: number): string {
  const inbound = input === 0 ? "" : formatTokens(input);
  const outbound = output === 0 ? "" : formatTokens(output);
  if (inbound === "" && outbound === "") return "";
  if (inbound === "") return formatOutbound(output);
  if (outbound === "") return `${UP}${inbound}`;
  return `${UP}${inbound} ${DOWN}${outbound}`;
}

type AssistantItem = Extract<TranscriptItem, { kind: "assistant" }>;

type ToolItem = Extract<TranscriptItem, { kind: "tool" }>;

function usageOf(item: TranscriptItem): AssistantUsage | undefined {
  return item.kind === "assistant" || item.kind === "tool"
    ? item.usage
    : undefined;
}

function startTsOf(item: TranscriptItem): number | undefined {
  if (item.kind === "user") return item.ts;
  if (item.kind === "assistant" || item.kind === "tool")
    return item.startTs ?? item.usage?.startTs;
  return undefined;
}

function tokensOf(chars: number): number {
  return Math.round(chars / CHARS_PER_TOKEN);
}

interface LiveDecode {
  startTs: number | undefined;

  chars: number;
}

/**
 * What one stretch of the log adds up to.
 *
 * The figures stand as running totals rather than as the rows they were read off.
 * A turn in flight redraws the log for every piece that arrives, and both boards —
 * the line under the turn and the strip over the composer — ask for the same sums:
 * held as rows, each of those paints walked the whole conversation again and
 * opened a record per row that carried usage.
 */
interface Scan {
  used: number;

  input: number;
  output: number;
  cost: number;

  /** The figures of the last row that carried usage, which answer a settled turn. */
  lastOutput: number;
  lastGenMs: number;

  firstStartTs: number | undefined;

  decode: LiveDecode | null;

  /** Call characters the running lines added before any row was answering. */
  waitingChars: number;

  /** And those added while a row was answering: they count against that answer. */
  liveChars: number;

  runningTools: number;

  endTs: number;

  earliest: number | undefined;
}

const emptyScan = (): Scan => ({
  used: 0,
  input: 0,
  output: 0,
  cost: 0,
  lastOutput: 0,
  lastGenMs: 0,
  firstStartTs: undefined,
  decode: null,
  waitingChars: 0,
  liveChars: 0,
  runningTools: 0,
  endTs: 0,
  earliest: undefined,
});

// How large a running call's arguments are, told once per row. The row stands for
// as long as the call runs, and the strip over the composer asks again every
// second it runs.
const callChars = new WeakMap<ToolItem, number>();

function callCharsOf(item: ToolItem): number {
  const kept = callChars.get(item);
  if (kept !== undefined) return kept;
  const chars = JSON.stringify(item.args).length;
  callChars.set(item, chars);
  return chars;
}

function streamedCharsOf(item: AssistantItem): number {
  return item.text.length + (item.reasoning?.length ?? 0);
}

function noteEarliest(figures: Scan, at: number | undefined): void {
  if (at === undefined || at <= 0) return;
  if (figures.earliest === undefined || at < figures.earliest)
    figures.earliest = at;
}

function noteUsage(figures: Scan, usage: AssistantUsage): void {
  figures.used += 1;
  figures.input += usage.input;
  figures.output += usage.output;
  figures.cost += usage.cost;
  figures.lastOutput = usage.output;
  figures.lastGenMs = usage.genMs;
  if (figures.firstStartTs === undefined) figures.firstStartTs = usage.startTs;
  figures.endTs = Math.max(figures.endTs, usage.endTs);
}

function noteRow(figures: Scan, item: TranscriptItem): void {
  const usage = usageOf(item);
  if (usage !== undefined) noteUsage(figures, usage);

  noteEarliest(figures, startTsOf(item));

  if (item.kind === "assistant") {
    if (item.streaming)
      figures.decode = { startTs: item.startTs, chars: streamedCharsOf(item) };
    return;
  }

  if (item.kind !== "tool") return;
  if (item.status !== "running") {
    figures.endTs = Math.max(figures.endTs, item.endTs ?? 0);
    return;
  }

  figures.runningTools += 1;
  const chars = callCharsOf(item);
  if (figures.decode === null) figures.waitingChars += chars;
  else figures.liveChars += chars;
}

/**
 * One turn of the log: the rows between one question and the next, and what they
 * add up to.
 *
 * The turns are what the walk of the log keeps. An answer in flight changes one
 * row — the row that is answering — and the rows above it stand where they were,
 * so the turns below the change are already counted and their figures are handed
 * back rather than walked again.
 */
interface TurnCut {
  begin: number;
  end: number;
  rows: TranscriptItem[];
  figures: Scan;

  startTs?: number;

  /** The question that opened the turn, whose own stamp the span counts. */
  openerTs?: number;

  footerId?: string;

  stats?: TurnStats | null;
}

interface CutWalk {
  items: readonly TranscriptItem[];
  cuts: TurnCut[];
}

// One walk stands here at a time. A window showing two logs at once — the
// conversation and the preview of a session picked out of the history — alternates
// between them and pays for a whole walk of each; only one of those is streaming.
let cutWalk: CutWalk | null = null;

const openCut = (begin: number): TurnCut => ({
  begin,
  end: begin - 1,
  rows: [],
  figures: emptyScan(),
});

function noteTurnRow(cut: TurnCut, item: TranscriptItem): void {
  cut.rows.push(item);
  noteRow(cut.figures, item);

  if (item.kind === "assistant" && item.usage !== undefined)
    cut.footerId = item.id;
  if (cut.startTs === undefined) {
    const began = startTsOf(item);
    if (began !== undefined) cut.startTs = began;
  }
}

function closedTurn(cut: TurnCut, kept: number): boolean {
  // A turn stands only once the question that closed it stands too, and the turns
  // run one after another without a gap, so the row below a turn is the one that
  // closed it. The last turn of the log has no such row: it is the one answering,
  // and it is counted again every piece that arrives.
  return cut.end + 1 < kept;
}

function turnCuts(items: readonly TranscriptItem[]): TurnCut[] {
  const walked = cutWalk;
  const kept = walked === null ? 0 : sharedPrefixOf(walked.items, items);
  const cuts =
    walked === null ? [] : walked.cuts.filter((cut) => closedTurn(cut, kept));

  // Counting starts again at the first row of the first turn that is not standing.
  const standing = cuts[cuts.length - 1];
  let cut = openCut(standing === undefined ? 0 : standing.end + 1);

  for (let index = cut.begin; index < items.length; index += 1) {
    const item = items[index]!;

    if (item.kind === "user") {
      cut.end = index - 1;
      if (cut.rows.length > 0) cuts.push(cut);
      cut = openCut(index);
      cut.openerTs = item.ts;
      if (item.ts !== undefined) cut.startTs = item.ts;
      continue;
    }

    noteTurnRow(cut, item);
  }

  cut.end = items.length - 1;
  if (cut.rows.length > 0 || cuts.length === 0) cuts.push(cut);

  cutWalk = { items, cuts };
  return cuts;
}

const earliestOf = (...moments: (number | undefined)[]): number | undefined => {
  let earliest: number | undefined;
  for (const moment of moments) {
    if (moment === undefined || moment <= 0) continue;
    if (earliest === undefined || moment < earliest) earliest = moment;
  }
  return earliest;
};

/**
 * The turns added up into one figure for the whole log.
 *
 * A turn's call characters count against an answer only once some row is
 * answering, so the fold carries whether an answer was open when the turn was
 * reached and keeps the last answer it saw as the live one.
 */
function foldTurns(cuts: readonly TurnCut[]): Scan {
  const total = emptyScan();

  for (const cut of cuts) {
    const figures = cut.figures;

    total.used += figures.used;
    total.input += figures.input;
    total.output += figures.output;
    total.cost += figures.cost;
    total.runningTools += figures.runningTools;
    total.endTs = Math.max(total.endTs, figures.endTs);
    if (figures.firstStartTs !== undefined && total.firstStartTs === undefined)
      total.firstStartTs = figures.firstStartTs;
    if (figures.used > 0) {
      total.lastOutput = figures.lastOutput;
      total.lastGenMs = figures.lastGenMs;
    }

    total.liveChars +=
      figures.liveChars + (total.decode === null ? 0 : figures.waitingChars);
    if (figures.decode !== null) total.decode = figures.decode;

    total.earliest = earliestOf(total.earliest, figures.earliest, cut.openerTs);
  }

  return total;
}

interface Measured {
  input: number;

  output: number;

  cost: number;

  tpsOutput: number;

  genMs: number;

  endTs: number;

  live: boolean;
}

function liveDecodeOf(figures: Scan): LiveDecode | null {
  const decode = figures.decode;
  return decode === null
    ? null
    : { startTs: decode.startTs, chars: decode.chars + figures.liveChars };
}

function liveRateOf(
  decode: LiveDecode,
  now: number,
): { tpsOutput: number; genMs: number } | null {
  if (decode.startTs === undefined) return null;
  const genMs = now - decode.startTs;
  if (decode.chars === 0 || genMs < LIVE_MIN_MS) return null;
  return { tpsOutput: tokensOf(decode.chars), genMs };
}

function measuredOf(figures: Scan, now: number): Measured {
  const decode = liveDecodeOf(figures);
  const rate = decode === null ? null : liveRateOf(decode, now);

  return {
    input: figures.input,
    output: figures.output + (decode === null ? 0 : tokensOf(decode.chars)),
    cost: figures.cost,
    tpsOutput: rate?.tpsOutput ?? figures.lastOutput,
    genMs: rate?.genMs ?? figures.lastGenMs,

    endTs: decode === null ? figures.endTs : Math.max(figures.endTs, now),
    live: decode !== null,
  };
}

function spanOf(
  endTs: number,
  startTs: number | undefined,
  sessionStart: number | undefined,
  clock: SessionClock,
): number {
  const start = startTs ?? sessionStart ?? endTs;
  const end = clock.running ? Math.max(endTs, clock.now) : endTs;
  return Math.max(0, end - start);
}

const statsCache = new Map<string, TurnStats>();

const STATS_CACHE_MAX = 1_024;

function sameStats(a: TurnStats, b: TurnStats): boolean {
  return (
    a.settled === b.settled &&
    a.input === b.input &&
    a.output === b.output &&
    a.cost === b.cost &&
    a.durMs === b.durMs &&
    a.tpsOutput === b.tpsOutput &&
    a.genMs === b.genMs
  );
}

// A turn whose figures did not move keeps the object it had. The row that carries
// the line of figures is memoised on that object, so a new one for a paint that
// changed no figure repaints the row for nothing.
function rememberedStats(footerId: string, stats: TurnStats): TurnStats {
  const previous = statsCache.get(footerId);
  if (previous !== undefined && sameStats(previous, stats)) return previous;
  if (statsCache.size >= STATS_CACHE_MAX) statsCache.clear();
  statsCache.set(footerId, stats);
  return stats;
}

function statsOfTurn(cut: TurnCut): TurnStats | null {
  if (cut.stats !== undefined) return cut.stats;

  const figures = cut.figures;
  if (figures.used === 0) {
    cut.stats = null;
    return null;
  }

  const measured = measuredOf({ ...figures, decode: null }, 0);
  const startTs =
    cut.startTs ?? figures.earliest ?? figures.firstStartTs ?? measured.endTs;

  const stats: TurnStats = {
    input: measured.input,
    output: measured.output,
    cost: measured.cost,
    durMs: Math.max(0, measured.endTs - startTs),
    tpsOutput: measured.tpsOutput,
    genMs: measured.genMs,

    settled: figures.decode === null && figures.runningTools === 0,
  };

  cut.stats = stats;
  return stats;
}

export function turnStatsById(
  items: readonly TranscriptItem[],
): Map<string, TurnStats> {
  const out = new Map<string, TurnStats>();
  for (const cut of turnCuts(items)) {
    const stats = statsOfTurn(cut);
    if (stats !== null && cut.footerId !== undefined)
      out.set(cut.footerId, rememberedStats(cut.footerId, stats));
  }

  return out;
}

export function conversationStats(
  items: readonly TranscriptItem[],
  clock: SessionClock,
  sessionStart?: number,
): ConversationStats | null {
  const figures = foldTurns(turnCuts(items));
  if (figures.used === 0 && figures.decode === null) return null;
  const measured = measuredOf(figures, clock.now);

  return {
    turns: figures.used + (figures.decode === null ? 0 : 1),
    input: measured.input,
    output: measured.output,
    cost: measured.cost,
    durMs: spanOf(measured.endTs, figures.earliest, sessionStart, clock),
    tpsOutput: measured.tpsOutput,
    genMs: measured.genMs,

    live: measured.live,
  };
}
