import { SIGNATURE_MAX_CHARS } from "../constants";
import { counted, partsLine } from "../../core/lib/agent/toolText";
import type {
  FileRecord,
  SkippedFile,
  SymbolDef,
  SymbolHit,
  SymbolIndex,
  SymbolRow,
} from "../types";

export function rowOf(hit: SymbolHit): SymbolRow {
  return {
    kind: hit.symbol.kind,
    name: hit.symbol.name,
    file: hit.path,
    at: hit.symbol.line,
    parent: hit.symbol.parent,
    exported: hit.symbol.exported,
    files_touching: hit.files_touching,
    signature: clip(hit.symbol.signature),
  };
}

export function rowOfDef(
  path: string,
  symbol: SymbolDef,
  touching = 0,
): SymbolRow {
  return {
    kind: symbol.kind,
    name: symbol.name,
    file: path,
    at: symbol.line,
    parent: symbol.parent,
    exported: symbol.exported,
    files_touching: touching,
    signature: clip(symbol.signature),
  };
}

function clip(text: string): string {
  const clean = text.replace(/\s+/gu, " ").trim();
  return clean.length <= SIGNATURE_MAX_CHARS
    ? clean
    : `${clean.slice(0, SIGNATURE_MAX_CHARS)}…`;
}

export function indexLine(index: SymbolIndex): string {
  return partsLine(
    counted(index.files.length, "file"),
    counted(index.symbols.length, "definition"),
    index.languages.length === 0
      ? "no language read"
      : index.languages.join(" "),
  );
}

export function fileLine(file: FileRecord): string {
  return partsLine(
    file.language,
    counted(file.lines, "line"),
    `${String(Math.round(file.bytes / 1024))} KB`,
  );
}

export function caveatsOf(index: SymbolIndex): string {
  const parts: string[] = [];
  for (const [reason, count] of skipCounts(index.skipped))
    parts.push(`${String(count)} ${reasonLabel(reason)}`);
  if (index.truncated)
    parts.push(
      "the file walk hit its cap, so the project is bigger than the index",
    );
  const partial = index.files.filter((file) => file.partial).length;
  if (partial > 0)
    parts.push(
      `${String(partial)} ${counted(partial, "file")} read only as far as its parse budget`,
    );
  return parts.join(" · ");
}

function skipCounts(skipped: readonly SkippedFile[]): [string, number][] {
  const counts = new Map<string, number>();
  for (const entry of skipped)
    counts.set(entry.reason, (counts.get(entry.reason) ?? 0) + 1);
  return [...counts.entries()].sort((left, right) => right[1] - left[1]);
}

function reasonLabel(reason: string): string {
  switch (reason) {
    case "too-large":
      return "files too large to read";
    case "binary":
      return "binary files";
    case "gone":
      return "files that vanished mid-walk";
    case "no-grammar":
      return "files of a language with no grammar";
    case "parse-failed":
      return "files the parser could not read";
    default:
      return `files skipped (${reason})`;
  }
}

export function ambiguityNote(name: string, crowd: number): string {
  if (crowd <= 1) return "";
  return `${String(crowd)} definitions share the name ${name}: give the file to point at one of them.`;
}

export function countsLine(
  counts: readonly { kind: string; count: number }[],
): string {
  return partsLine(
    ...counts.map((entry) => `${entry.kind} ${String(entry.count)}`),
  );
}

export function fanLine(inbound: number, outbound: number): string {
  return `fan-in ${String(inbound)} · fan-out ${String(outbound)}`;
}
