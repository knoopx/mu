import { counted, partsLine } from "../agent/toolText";
import type { ToolRowTone } from "../ui/toolRowPaint";
import type { CallShape } from "./types";

export const SEVERITIES: readonly string[] = [
  "error",
  "warning",
  "note",
  "fatal",
];

export interface Finding {
  file: string;

  line: number;

  column: number;

  endColumn: number;

  place: string;

  code: string;

  severity: string;
  message: string;
}

export interface FindingMark extends Finding {
  source: string;

  start: number;

  length: number;
}

export const DIAGNOSTICS_FIELD = "diagnostics";

const TS_LINE =
  /^(?<file>.+?\.(?:ts|tsx|js|jsx|mjs|cjs|json))\((\d+),(\d+)\): (error|warning)(?: (TS\w+))?: (?<message>.*)$/;

const CODED_LINE =
  /^(?<file>\S.*?):(\d+):(\d+): (?:(error|warning|note|fatal):\s+|([A-Z][A-Z0-9_]{1,6})\s+)(?<message>.*)$/;

const PLAIN_LINE =
  /^(?<file>\S.*?):(\d+): (error|warning|note): (?<message>.*)$/;

export function findingOf(line: string): Finding | null {
  const ts = TS_LINE.exec(line);
  if (ts?.groups !== undefined)
    return {
      file: ts.groups["file"] ?? "",
      line: Number(ts[2] ?? 0),
      column: Number(ts[3] ?? 0),
      endColumn: 0,
      place: `${ts.groups["file"]}:${ts[2]}:${ts[3]}`,
      code: ts[5] ?? "",
      severity: ts[4] ?? "",
      message: ts.groups["message"] ?? "",
    };

  const coded = CODED_LINE.exec(line);
  if (coded?.groups !== undefined)
    return {
      file: coded.groups["file"] ?? "",
      line: Number(coded[2] ?? 0),
      column: Number(coded[3] ?? 0),
      endColumn: 0,
      place: `${coded.groups["file"]}:${coded[2]}:${coded[3]}`,
      code: coded[5] ?? "",
      severity: coded[4] ?? "",
      message: coded.groups["message"] ?? "",
    };

  const plain = PLAIN_LINE.exec(line);
  if (plain?.groups !== undefined)
    return {
      file: plain.groups["file"] ?? "",
      line: Number(plain[2] ?? 0),
      column: 0,
      endColumn: 0,
      place: `${plain.groups["file"]}:${plain[2]}`,
      code: "",
      severity: plain[3] ?? "",
      message: plain.groups["message"] ?? "",
    };

  return null;
}

export const findingToneOf = (severity: string): ToolRowTone | null =>
  severity === "error" || severity === "fatal"
    ? "bad"
    : severity === "warning"
      ? "warn"
      : null;

const WORD = /[\p{L}\p{N}_$]/u;

export function spanOf(
  source: string,
  column: number,
  endColumn = 0,
): { start: number; length: number } {
  const line = source.replace(/\s+$/, "");
  const first = line.length - line.trimStart().length;
  const wholeLine = {
    start: first,
    length: Math.max(1, line.trimEnd().length - first),
  };
  if (column <= 0 || column > line.length) return wholeLine;

  const start = column - 1;
  if (endColumn > start) return { start, length: endColumn - start };

  if (!WORD.test(line.charAt(start))) return { start, length: 1 };

  let end = start;
  while (end < line.length && WORD.test(line.charAt(end))) end += 1;
  return { start, length: Math.max(1, end - start) };
}

export function findingsOfText(text: string): Finding[] {
  const findings: Finding[] = [];
  for (const line of text.split("\n")) {
    const finding = findingOf(line.trim());
    if (finding !== null) findings.push(finding);
  }
  return findings;
}

function placeOf(entry: Record<string, unknown>): string {
  const file = typeof entry["file"] === "string" ? entry["file"] : "";
  const line =
    typeof entry["line"] === "number" && entry["line"] > 0
      ? String(entry["line"])
      : "";
  const column =
    typeof entry["column"] === "number" && entry["column"] > 0
      ? String(entry["column"])
      : "";
  return [file, line, column].filter((part) => part !== "").join(":");
}

export function findingsOfDetails(details: unknown): Finding[] {
  if (typeof details !== "object" || details === null) return [];
  const list = (details as Record<string, unknown>)[DIAGNOSTICS_FIELD];
  if (!Array.isArray(list)) return [];

  const findings: Finding[] = [];
  for (const value of list) {
    if (typeof value !== "object" || value === null) continue;
    const entry = value as Record<string, unknown>;
    const text = (
      key: "file" | "place" | "code" | "severity" | "message",
    ): string => (typeof entry[key] === "string" ? entry[key] : "");
    const number = (key: "line" | "column" | "endColumn"): number =>
      typeof entry[key] === "number" && Number.isFinite(entry[key])
        ? (entry[key] as number)
        : 0;

    const finding: Finding = {
      file: text("file"),
      line: number("line"),
      column: number("column"),
      endColumn: number("endColumn"),
      place: text("place") === "" ? placeOf(entry) : text("place"),
      code: text("code"),
      severity: text("severity").toLowerCase(),
      message: text("message"),
    };

    if (finding.message === "" && finding.place === "") continue;
    findings.push(finding);
  }
  return findings;
}

export function marksOf(
  call: CallShape,
  findings = findingsOfDetails(call.details),
): FindingMark[] {
  const read = call.readFile;
  return findings.map((finding) => {
    const source =
      read === undefined || finding.file === "" || finding.line <= 0
        ? ""
        : (read(finding.file)?.split("\n")[finding.line - 1] ?? "");
    const span = spanOf(source, finding.column, finding.endColumn);
    return { ...finding, source, start: span.start, length: span.length };
  });
}

export function findingFiguresOf(findings: readonly Finding[]): string {
  const { stated, unstated } = severityTallyOf(findings);
  return partsLine(
    ...stated,
    ...(unstated === 0 ? [] : [counted(unstated, "finding")]),
  );
}

export function severityTallyOf(findings: readonly Finding[]): SeverityTally {
  const counts = severityCountsOf(findings);
  return {
    counts,
    stated: SEVERITIES.filter((word) => (counts.get(word) ?? 0) > 0).map(
      (word) => counted(counts.get(word) ?? 0, word),
    ),
    unstated: counts.get("") ?? 0,
  };
}

export interface SeverityTally {
  counts: ReadonlyMap<string, number>;

  stated: string[];

  unstated: number;
}

export function severityCountsOf(
  findings: readonly Finding[],
): ReadonlyMap<string, number> {
  const counts = new Map<string, number>();
  for (const finding of findings)
    counts.set(finding.severity, (counts.get(finding.severity) ?? 0) + 1);
  return counts;
}
