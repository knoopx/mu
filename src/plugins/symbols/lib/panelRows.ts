import type { IconName } from "adwaita-gpuix";
import type {
  ComposerPanelRow,
  ComposerPreviewSpec,
} from "../../core/components/composer/Composer";
import { iconForFile } from "../../core/lib/files/fileIcons";
import { readSource } from "../../core/lib/languages/source";
import { counted, partsLine } from "../../core/lib/agent/toolText";
import type { ReferenceRead } from "./references";
import { PLACE_MAX_CHARS, PREVIEW_BAND, PREVIEW_MAX_LINES } from "../constants";
import type { ReferenceRow, SymbolHit } from "../types";

const KIND_MARKS: Readonly<Record<string, IconName>> = {
  module: "extension",
  namespace: "folder",
  class: "category",
  interface: "schema",
  trait: "layers",
  struct: "dataObject",
  enum: "list",
  type: "token",
  impl: "build",
  constructor: "buildCircle",
  function: "function",
  method: "functions",
  property: "sell",
  field: "textSnippet",
  constant: "numbers",
  variable: "label",
};

export function kindMark(kind: string): IconName {
  return KIND_MARKS[kind] ?? "code";
}

export const REACH_MARK: IconName = "hub";

const PATH_ELISION = "…/";

export function filePlace(path: string, budget = PLACE_MAX_CHARS): string {
  if (path.length <= budget) return path;
  const parts = path.split("/");
  const file = parts.at(-1) ?? path;

  if (file.length > budget) return file;
  const kept = [file];
  for (let at = parts.length - 2; at >= 0; at--) {
    const wider = [parts[at] ?? "", ...kept].join("/");
    if (PATH_ELISION.length + wider.length > budget) break;
    kept.unshift(parts[at] ?? "");
  }
  return `${PATH_ELISION}${kept.join("/")}`;
}

export function symbolPanelRows(
  hits: readonly SymbolHit[],
): ComposerPanelRow[] {
  return hits.map((hit) => ({
    kind: "option",
    key: hit.key,
    label: hit.symbol.name,
    icon: kindMark(hit.symbol.kind),
    figures: [
      { text: `L${String(hit.symbol.line)}` },
      hit.files_touching > 0
        ? { icon: REACH_MARK, text: String(hit.files_touching) }
        : { text: "" },
    ],
  }));
}

export const referenceKey = (path: string): string => `file:${path}`;

const fileNameOf = (path: string): string => path.split("/").pop() ?? path;

const folderOf = (path: string): string =>
  path.slice(0, Math.max(0, path.lastIndexOf("/")));

export function referencePanelRows(
  rows: readonly ReferenceRow[],
): ComposerPanelRow[] {
  return rows.map((row) => ({
    kind: "option",
    key: referenceKey(row.file),
    label: fileNameOf(row.file),
    icon: iconForFile(row.file),
    place: filePlace(folderOf(row.file)),
    figures: [
      { text: `L${String(row.first)}` },
      { text: `${String(row.sites)}×` },
    ],
    ...(row.roles === "" ? {} : { description: row.roles }),
  }));
}

export function symbolStatusText(
  index: {
    files: readonly unknown[];
    symbols: readonly unknown[];
    languages: readonly string[];
    truncated: boolean;
    skipped: readonly unknown[];
    reparsed: number;
    ms: number;
  },
  matched: number,
  shown: number,
  query: string,
): string {
  const reach = partsLine(
    counted(index.files.length, "file"),
    counted(index.symbols.length, "definition"),
    index.languages.length === 0
      ? "no language read"
      : index.languages.join(" "),
  );
  const found =
    query.trim() === ""
      ? ""
      : `${String(shown)} of ${String(matched)} match ${JSON.stringify(query)}`;
  const caveats = index.truncated
    ? "the walk hit its file cap"
    : index.skipped.length > 0
      ? `${String(index.skipped.length)} ${counted(index.skipped.length, "file")} skipped`
      : "";
  return partsLine(reach, found, caveats, `${String(index.ms)}ms`);
}

export function symbolsEmptyText(
  query: string,
  files: number,
  languages: readonly string[],
): string {
  if (files === 0) return "nothing here is written in a language the app reads";
  if (query.trim() === "")
    return `no definitions found${
      languages.length === 0 ? "" : ` in ${languages.join(", ")}`
    }`;
  return `no definition matches ${JSON.stringify(query)}`;
}

export function referencesEmptyText(name: string, path: string): string {
  return `\`${name}\` in ${path} is named by no other file`;
}

export function fileStatusText(
  path: string,
  definitions: number,
  shown: number,
  query: string,
): string {
  const found =
    query.trim() === ""
      ? ""
      : `${String(shown)} of ${String(definitions)} match ${JSON.stringify(query)}`;
  return partsLine(path, counted(definitions, "definition"), found);
}

export function referencesStatusText(
  name: string,
  path: string,
  read: ReferenceRead,
  query: string,
): string {
  const found =
    query.trim() === ""
      ? ""
      : `${String(read.files)} shown match ${JSON.stringify(query)}`;
  const crowd = read.others.length;
  return partsLine(
    `\`${name}\` in ${path}`,
    counted(read.sites, "site"),
    counted(read.files, "file"),
    read.truncated
      ? `the ${String(read.candidates)} files that say the name were cut at the scan's cap`
      : "",
    crowd > 0 ? `${counted(crowd, "definition")} of that name elsewhere` : "",
    found,
  );
}

export function symbolPreviewOf(
  root: string,
  hit: SymbolHit,
): ComposerPreviewSpec {
  return {
    path: hit.path,
    lines: bandAround(root, hit.path, hit.symbol.line),

    note: partsLine(
      hit.path,
      `${hit.symbol.kind} ${hit.symbol.name}`,
      hit.symbol.parent === "" ? "" : `in ${hit.symbol.parent}`,
      `line ${String(hit.symbol.line)} of ${String(hit.symbol.endLine)}`,
      hit.files_touching > 0
        ? `${counted(hit.files_touching, "file")} reach${
            hit.files_touching === 1 ? "es" : ""
          } it`
        : "nothing else imports it",
    ),
  };
}

function bandAround(root: string, path: string, line: number): string[] {
  const read = readSource(`${root}/${path}`);
  if (!read.ok) return [];
  const all = read.text.split("\n");
  const from = Math.max(1, line - PREVIEW_BAND);
  const to = line + PREVIEW_BAND;
  const lines: string[] = [];
  const start = Math.min(from - 1, Math.max(0, all.length - 1));
  for (let at = start; at < Math.min(all.length, to); at++) {
    lines.push(all[at]);
    if (lines.length >= PREVIEW_MAX_LINES) break;
  }
  return lines;
}

export function referencePreviewOf(
  root: string,
  name: string,
  row: ReferenceRow,
): ComposerPreviewSpec {
  return {
    path: row.file,
    lines: bandAround(root, row.file, row.first),
    note: partsLine(
      row.file,
      `references to ${name}`,
      `${counted(row.sites, "site")} here`,
      `first at line ${String(row.first)}`,
      row.roles,
    ),
  };
}

export function symbolInstructionOf(hit: SymbolHit): string {
  const from = hit.symbol.line;
  const to = Math.max(from, hit.symbol.endLine);
  const span = to > from ? `${String(from)}–${String(to)}` : String(from);
  return `Read ${hit.path} lines ${span}: the ${hit.symbol.kind} \`${hit.symbol.name}\`.`;
}

export function referenceInstructionOf(
  name: string,
  row: ReferenceRow,
): string {
  return `Read ${row.file} from line ${String(row.first)}: a reference to \`${name}\` (${row.roles}).`;
}
