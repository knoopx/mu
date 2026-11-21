import type { FileTreeEntry } from "../../components/FileTreeRows";
import type { FindingMark } from "./findings";
import type { TestFile } from "../testing/types";
import type { ToolPaintRow, ToolRowTone } from "../ui/toolRowPaint";

export type LensId = string;

export interface Stage {
  program: string;

  sub: string;

  args: readonly string[];
}

export interface CommandShape {
  stages: readonly Stage[];

  parsed: boolean;
}

export interface Segment {
  label: string;

  lines: readonly string[];
}

export interface LensInput {
  command: string;
  shape: CommandShape;

  label: string;

  lines: readonly string[];
}

export type LensBlock =
  | { kind: "rows"; rows: readonly ToolPaintRow[]; hidden: number }
  | {
      kind: "grid";
      head: readonly string[];
      rows: readonly (readonly string[])[];
      hidden: number;
    }
  | LensTreeBlock
  | { kind: "patch"; patch: string; fileHeader: boolean }
  | { kind: "quote"; text: string; path: string }
  | { kind: "document"; text: string; path: string }
  | {
      kind: "picture";
      src: string;
      mimeType: string;
      bytes: number;

      title: string;
    }
  | LensTestBlock
  | LensChangesBlock
  | LensFindingsBlock
  | { kind: "print"; text: string };

export interface LensFindingsBlock {
  kind: "findings";

  path: string;

  marks: readonly FindingMark[];
}

export interface LensTreeBlock {
  kind: "tree";
  entries: readonly FileTreeEntry[];
  hidden: number;
}

export interface ChangedFile {
  path: string;

  status: string;

  insertions: number;
  deletions: number;

  stat?: {
    changed: number;
    additions: number;
    deletions: number;
  };
}

export interface LensChangesBlock {
  kind: "changes";
  files: readonly ChangedFile[];
  hidden: number;
}

export interface LensTestBlock {
  kind: "tests";

  suites: readonly TestFile[];
}

export interface LensReading {
  caption: string;

  blocks: readonly LensBlock[];

  consumed: number;

  folded?: number;

  tone?: ToolRowTone;
}

export interface Lens {
  id: LensId;

  name: string;

  statesAbove?: boolean;

  rank?: number;

  match(input: LensInput): number;

  read(input: LensInput): LensReading | null;
}

export interface CallShape {
  tool: string;

  status: CallStatus;

  phase: CallPhase;

  args: Readonly<Record<string, unknown>>;

  path: string;

  command: string;

  shape: CommandShape;

  output: string;

  details: unknown;

  picture?: CallPicture;

  readFile?(path: string): string | null;
}

export type CallStatus = "running" | "ok" | "error";

export type CallPhase = "input" | "answer" | "done";

export interface CallPicture {
  src: string;
  mimeType: string;
  bytes: number;
}

export interface CallReading {
  statement: string;
  blocks: readonly LensBlock[];

  tone?: ToolRowTone;
}

export interface CallRule {
  id: string;

  name: string;

  tools: readonly string[];

  rank?: number;

  match(call: CallShape): number;

  read(call: CallShape): CallReading | null;

  preview?(call: CallShape): string | null;
}

export interface CalledPart {
  kind: "call";
  rule: CallRule;
  reading: CallReading;
}

export interface LensedPart {
  kind: "lens";
  lens: Lens;
  reading: LensReading;
}

export interface PrintedPart {
  kind: "print";
  lines: readonly string[];
}

export interface RulePart {
  kind: "rule";

  label: string;
}

export type AnswerPart = CalledPart | LensedPart | PrintedPart | RulePart;

export interface LensResult {
  parts: readonly AnswerPart[];

  note: string;

  status: string;

  readBy: readonly string[];
}
