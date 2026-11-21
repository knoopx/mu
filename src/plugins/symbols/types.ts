import type { Shortcut } from "adwaita-gpuix/shortcuts";
import type {
  ComposerPanelRow,
  ComposerPreviewSpec,
} from "../core/components/composer/Composer";
import type { SymbolsLevel } from "./lib/shortcuts";
import type { SourceLanguage } from "../core/lib/languages/languages";
import type { ToolPaintRow, ToolRowCell } from "../core/lib/ui/toolRowPaint";

export type SymbolKind =
  | "module"
  | "namespace"
  | "class"
  | "interface"
  | "trait"
  | "struct"
  | "enum"
  | "type"
  | "impl"
  | "constructor"
  | "function"
  | "method"
  | "property"
  | "field"
  | "constant"
  | "variable";

export interface SymbolDef {
  kind: SymbolKind;
  name: string;

  line: number;
  endLine: number;

  parent: string;

  exported: boolean;

  signature: string;
}

export interface ImportClause {
  specifier: string;

  names: string[];

  type_only: boolean;

  line: number;
}

export interface FileRecord {
  path: string;
  language: SourceLanguage;

  bytes: number;
  lines: number;

  symbols: SymbolDef[];
  imports: ImportClause[];

  partial: boolean;
}

export type SkipReason =
  | "too-large"
  | "binary"
  | "gone"
  | "no-grammar"
  | "parse-failed";

export interface SkippedFile {
  path: string;
  reason: SkipReason;
}

export interface Edge {
  from: string;
  to: string;
  specifier: string;
  names: string[];
  type_only: boolean;
  resolved: boolean;
}

export interface SymbolHit {
  key: string;
  path: string;
  symbol: SymbolDef;

  files_touching: number;
}

export interface SymbolIndex {
  root: string;

  files: FileRecord[];
  byPath: Map<string, FileRecord>;
  edges: Edge[];
  symbols: SymbolHit[];

  languages: string[];

  skipped: SkippedFile[];

  truncated: boolean;

  reparsed: number;

  ms: number;
}

export type SiteRole =
  | "declaration"
  | "import"
  | "call"
  | "type"
  | "write"
  | "member"
  | "read";

export interface ReferenceSite {
  path: string;
  line: number;
  role: SiteRole;

  through: string;
}

export interface ReferenceRow {
  file: string;
  sites: number;
  first: number;

  roles: string;

  through: string;
}

export interface SymbolsOutlineParams {
  path: string;
  kind?: string;
  limit?: number;
}

export interface SymbolsOutlineDetails {
  status: SymbolsStatus;
  error: string;
  file: string;
  language: string;
  symbols: number;
  counts: { kind: string; count: number }[];
  rows: SymbolRow[];
  omitted: number;
  partial: boolean;
  elapsed_ms: number;
}

export interface SymbolsFindParams {
  name: string;
  kind?: string;
  file?: string;
  limit?: number;
}

export interface SymbolsFindDetails {
  status: SymbolsStatus;
  error: string;
  name: string;
  kind: string;
  file_filter: string;
  files: number;
  definitions: number;
  ambiguous: boolean;
  rows: SymbolRow[];
  omitted: number;

  indexed_files: number;
  languages: string[];
  skipped: number;
  truncated: boolean;
  elapsed_ms: number;
}

export interface SymbolsReferencesParams {
  name: string;
  file?: string;
  scope?: string;
  limit?: number;
}

export interface SymbolsReferencesDetails {
  status: SymbolsStatus;
  error: string;

  name: string;
  file: string;

  declared_in: string;
  declared_at: number;
  declared_kind: string;

  scope: string;
  sites: number;
  files: number;
  fan_in: number;
  fan_out: number;

  rows: ReferenceRow[];
  omitted: number;

  indexed_files: number;
  candidates: number;
  elapsed_ms: number;
}

export interface SymbolsDependenciesParams {
  path?: string;

  direction?: string;
  limit?: number;
}

export interface DependencyRow {
  direction: string;
  file: string;
  names: string;
  via: string;
  type_only: boolean;
}

export interface SymbolsDependenciesDetails {
  status: SymbolsStatus;
  error: string;

  file: string;
  direction: string;

  fan_in: number;
  fan_out: number;

  cycle: string[];

  files: number;
  edges: number;

  rows: DependencyRow[];
  omitted: number;

  indexed_files: number;
  truncated: boolean;
  elapsed_ms: number;
}

export type SymbolsStatus = "ok" | "empty" | "unsupported" | "failed";

export interface SymbolRow {
  kind: string;
  name: string;
  file: string;
  at: number;
  parent: string;
  exported: boolean;
  files_touching: number;
  signature: string;
}

export type SymbolsCell = ToolRowCell;

export interface SymbolsToolView {
  tool: string;
  status: SymbolsStatus | "";
  headline: string;
  cells: SymbolsCell[];
  rows: ToolPaintRow[];
  omitted: number;
  note: string;
}

export interface SymbolsAnchor {
  path: string;
  name: string;
}

export interface SymbolsPanelApi {
  index: SymbolIndex;
  loading: boolean;
  error: string | null;

  level: SymbolsLevel;

  anchor: SymbolsAnchor | null;

  hits: readonly SymbolHit[];

  references: readonly ReferenceRow[];

  rows: readonly ComposerPanelRow[];
  total: number;

  statusText: string;
  emptyText: string;

  busy: boolean;

  busyText?: string;

  placeholder: string;

  keys: readonly Shortcut[];

  previewRow(key: string): ComposerPreviewSpec | undefined;

  askRow(key: string): string;

  runKey(id: string, rowKey: string): boolean;
}
