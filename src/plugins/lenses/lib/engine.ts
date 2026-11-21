import {
  LENS_WINDOW,
  MAX_PARTS,
  MAX_SCAN_OFFSET,
  MIN_CONFIDENCE,
  MIN_LENS_LINES,
  MIN_LENS_SHARE,
  READING_CACHE,
} from "../constants";
import type {
  AnswerPart,
  CallRule,
  CallShape,
  CommandShape,
  Lens,
  LensBlock,
  LensId,
  LensInput,
  LensReading,
  LensResult,
  Segment,
} from "../../core/lib/lenses/types";
import { isRenderableImage } from "adwaita-gpuix";
import { headerLineOf } from "../../core/lib/agent/toolPreview";
import { commandShapeOf } from "../../core/lib/lenses/command";
import { lensTable, ruleCovers, ruleTable } from "./registry";
import {
  harnessNoteOf,
  isBlockRule,
  isRuleOfMarks,
  segmentsOf,
} from "./segment";
import { linesOf } from "../../core/lib/lenses/text";

function worthReading(consumed: number, remaining: number): boolean {
  if (consumed < MIN_LENS_LINES) return false;
  if (remaining <= 6) return consumed >= Math.ceil(remaining * MIN_LENS_SHARE);
  return true;
}

function echoedRulesOf(shape: CommandShape): ReadonlySet<string> {
  const rules = new Set<string>();
  for (const stage of shape.stages) {
    if (stage.program !== "echo" && stage.program !== "printf") continue;
    for (const arg of stage.args) {
      const bare = (arg ?? "").replace(/^['"]|['"]$/g, "").trim();
      if (isRuleOfMarks(bare)) rules.add(bare);
    }
  }
  return rules;
}

const marksRunOf = (lines: readonly string[]): boolean => {
  const marks = lines.filter((line) => line.trim() !== "");
  return marks.length > 0 && marks.every(isRuleOfMarks);
};

function printPartsOf(
  lines: readonly string[],
  echoed: ReadonlySet<string>,
): AnswerPart[] {
  if (marksRunOf(lines)) return [{ kind: "rule", label: "" }];

  const seamOf = (line: string): boolean => {
    const bare = (line ?? "").trim();
    return isRuleOfMarks(bare) && echoed.has(bare);
  };

  const seam: AnswerPart = { kind: "rule", label: "" };
  const parts: AnswerPart[] = [];
  let run: string[] = [];
  const flush = (): void => {
    if (run.some((line) => line.trim() !== ""))
      parts.push({ kind: "print", lines: run });
    run = [];
  };

  for (const line of lines) {
    if (seamOf(line)) {
      flush();
      parts.push(seam);
      continue;
    }
    run.push(line);
  }
  flush();

  return parts;
}

// The next line that closes a block: a rule of marks the answer never named.
const ruleLineAfter = (lines: readonly string[], from: number): number => {
  for (let at = from; at < lines.length; at += 1)
    if (isBlockRule(lines[at] ?? "")) return at;
  return -1;
};

// Where a reading attempt stops: the end of the block it started in.
const blockEnd = (
  lines: readonly string[],
  from: number,
  limit: number,
): number => {
  for (let at = from; at < limit; at += 1)
    if (isBlockRule(lines[at] ?? "")) return at;
  return limit;
};

interface Candidate {
  lens: Lens;
  reading: LensReading;
  offset: number;
  score: number;
}

function bestReading(
  segment: Segment,
  from: number,
  shape: CommandShape,
  command: string,
): Candidate | null {
  let best: Candidate | null = null;

  const lenses = lensTable();

  for (let offset = from; offset < segment.lines.length; offset += 1) {
    if (offset - from > MAX_SCAN_OFFSET) break;
    // A reading is asked of one block. The block ends where the answer drew a
    // rule, so the run on the other side is not counted against it.
    const offered = segment.lines.slice(
      offset,
      blockEnd(segment.lines, offset, offset + LENS_WINDOW),
    );
    if (offered.length < MIN_LENS_LINES) continue;
    const input: LensInput = {
      command,
      shape,
      label: segment.label,
      lines: offered,
    };

    for (const lens of lenses) {
      const score = lens.match(input);
      if (score < MIN_CONFIDENCE) continue;
      if (best !== null && score <= best.score) continue;
      const reading = lens.read(input);
      if (reading === null) continue;
      // Worth is asked of what is left of the answer, not of the block: a block
      // cut short by a rule must not count as an answer worth reading on its own.
      if (!worthReading(reading.consumed, segment.lines.length - offset))
        continue;
      best = { lens, reading, offset, score };
    }

    if (best !== null && best.offset === offset && best.score >= SURE_SCORE)
      break;
  }

  return best;
}

const readingPartsIn = (parts: readonly AnswerPart[]): number =>
  parts.filter((part) => part.kind === "lens" || part.kind === "call").length;

function lensSegment(
  segment: Segment,
  shape: CommandShape,
  command: string,
  parts: AnswerPart[],
): boolean {
  if (segment.label !== "") parts.push({ kind: "rule", label: segment.label });

  let index = 0;
  let emitted = 0;
  let readings = 0;
  const echoed = echoedRulesOf(shape);

  while (index < segment.lines.length && readingPartsIn(parts) < MAX_PARTS) {
    const found = bestReading(segment, index, shape, command);

    if (found === null) {
      // A block the answer set off behind an unnamed rule is still the answer's
      // own block: the scan stops at the rule, not at the block before it.
      const next = ruleLineAfter(segment.lines, index);
      if (next < 0) break;
      index = next + 1;
      continue;
    }

    if (found.offset > emitted)
      parts.push(
        ...printPartsOf(segment.lines.slice(emitted, found.offset), echoed),
      );

    parts.push({ kind: "lens", lens: found.lens, reading: found.reading });
    readings += 1;
    index = found.offset + found.reading.consumed;
    emitted = index;
  }

  if (emitted < segment.lines.length)
    parts.push(...printPartsOf(segment.lines.slice(emitted), echoed));

  return readings > 0;
}

const SURE_SCORE = 0.9;

const cache = new Map<string, LensResult | null>();

function remember(key: string, result: LensResult | null): LensResult | null {
  cache.set(key, result);
  if (cache.size > READING_CACHE) {
    const oldest = cache.keys().next();
    if (!oldest.done) cache.delete(oldest.value);
  }
  return result;
}

export function lensOutputOf(
  command: string,
  output: string,
): LensResult | null {
  const key = `${command}\u0000${output}`;
  const cached = cache.get(key);
  if (cached !== undefined) return cached;

  const { note, status, kept } = harnessNoteOf(linesOf(output));
  if (kept.length === 0) return remember(key, null);

  const shape = commandShapeOf(command);
  const parts: AnswerPart[] = [];
  let lensed = false;
  let seams = 0;
  for (const segment of segmentsOf(kept)) {
    if (segment.label !== "") seams += 1;
    if (lensSegment(segment, shape, command, parts)) lensed = true;
  }

  if (!lensed && seams === 0) return remember(key, null);

  const readBy: LensId[] = [];
  for (const part of parts) if (part.kind === "lens") readBy.push(part.lens.id);

  return remember(key, { parts, note, status, readBy });
}

export function lensesFiredFor(command: string, output: string): LensId[] {
  const result = lensOutputOf(command, output);
  return result === null ? [] : ([...result.readBy] as LensId[]);
}

export function callRuleFor(call: CallShape): CallRule | null {
  let best: { rule: CallRule; score: number } | null = null;

  for (const rule of ruleTable()) {
    if (!ruleCovers(rule, call.tool)) continue;
    const score = rule.match(call);
    if (score < MIN_CONFIDENCE) continue;
    if (best !== null && score <= best.score) continue;
    best = { rule, score };
  }

  return best === null ? null : best.rule;
}

export function callAnswerOf(call: CallShape): LensResult | null {
  const rule = callRuleFor(call);
  if (rule !== null) {
    const reading = rule.read(call);
    if (reading !== null)
      return {
        parts: [{ kind: "call", rule, reading }],
        note: "",
        status: "",
        readBy: [rule.id],
      };
  }

  if (call.command !== "" && call.status !== "running")
    return lensOutputOf(call.command, call.output);
  return null;
}

export function statementOf(part: AnswerPart): string {
  if (part.kind === "print" || part.kind === "rule") return "";
  if (part.kind === "call") return part.reading.statement;
  return part.reading.caption.trim();
}

export function blockStatementOf(part: AnswerPart): string {
  if (part.kind !== "lens" || part.lens.statesAbove !== false)
    return statementOf(part);
  return "";
}

const readingsOf = (result: LensResult): readonly AnswerPart[] =>
  result.parts.filter((part) => part.kind === "lens" || part.kind === "call");

export function headerCarries(result: LensResult): boolean {
  const readings = readingsOf(result);
  if (readings.length !== 1) return false;
  const one = readings[0];
  return one !== undefined && statementOf(one) !== "";
}

export function blockPaints(block: LensBlock): boolean {
  switch (block.kind) {
    case "picture":
      return isRenderableImage(block.src, block.mimeType);
    case "rows":
    case "grid":
      return block.rows.length > 0;
    case "tree":
      return block.entries.length > 0;
    case "changes":
      return block.files.length > 0;
    case "tests":
      return block.suites.some(
        (suite) => suite.tests.length > 0 || suite.failed > 0,
      );
    case "patch":
      return block.patch.trim() !== "";
    case "findings":
      return block.marks.length > 0;
    case "document":
      return block.text.trim() !== "";
    default:
      return block.text.trim() !== "";
  }
}

export function cardPaints(result: LensResult): boolean {
  const onHeader = headerCarries(result);
  return result.parts.some((part) => {
    if (part.kind === "print")
      return part.lines.some((line) => line.trim() !== "");

    if (part.kind === "rule") return part.label !== "";
    return (
      (!onHeader && blockStatementOf(part) !== "") ||
      part.reading.blocks.some(blockPaints)
    );
  });
}

export function cardPaintsFor(call: CallShape): boolean {
  const answer = callAnswerOf(call);
  return answer === null ? call.output.trim() !== "" : cardPaints(answer);
}

export function callPreviewOf(call: CallShape): string | null {
  const answer = callAnswerOf(call);
  if (answer === null) return null;

  const readings = readingsOf(answer);

  if (readings.length !== 1) return null;
  const one = readings[0];
  if (one === undefined) return null;

  if (one.kind === "call") return one.rule.preview?.(call) ?? null;

  return headerLineOf(call.command === "" ? call.path : call.command, [
    statementOf(one),
  ]);
}
