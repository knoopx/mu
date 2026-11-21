import type { ToolsetRef } from "../core/lib/plugin/toolsets";

import type { BadgeVariant, IconName } from "adwaita-gpuix";
import type { SourceLanguage } from "../core/lib/languages/languages";

export const SYMBOLS_OUTLINE_TOOL = "symbols-outline";
export const SYMBOLS_FIND_TOOL = "symbols-find";
export const SYMBOLS_REFERENCES_TOOL = "symbols-references";
export const SYMBOLS_DEPENDENCIES_TOOL = "symbols-dependencies";

export const SYMBOLS_TOOL_NAMES: readonly string[] = [
  SYMBOLS_OUTLINE_TOOL,
  SYMBOLS_FIND_TOOL,
  SYMBOLS_REFERENCES_TOOL,
  SYMBOLS_DEPENDENCIES_TOOL,
];

export const DEFAULT_ROW_LIMIT = 30;
export const MAX_ROW_LIMIT = 200;

export const MAX_INDEX_FILES = 4_000;

export const MAX_SYMBOLS_PER_FILE = 500;

export const INDEX_PARSE_BUDGET_MS = 400;

export const INDEX_CHUNK_FILES = 24;

export const SYMBOL_LANGUAGES: readonly SourceLanguage[] = [
  "typescript",
  "tsx",
  "javascript",
  "python",
  "go",
  "rust",
  "java",
  "ruby",
  "php",
  "csharp",
  "cpp",
  "bash",
];

export const OUTLINE_MARK: IconName = "notes";
export const FIND_MARK: IconName = "search";
export const REFERENCES_MARK: IconName = "accountTree";
export const DEPENDENCIES_MARK: IconName = "altRoute";
export const PANEL_MARK: IconName = "code";

export const PANEL_ROW_LIMIT = 400;

export const MAX_REFERENCE_CANDIDATES = 600;

export const PREVIEW_BAND = 14;
export const PREVIEW_MAX_LINES = 48;

export const PANEL_LIST_WIDTH = 420;

export const PLACE_MAX_CHARS = 22;

export const SIGNATURE_MAX_CHARS = 120;

export const SYMBOL_KIND_ORDER: readonly string[] = [
  "module",
  "namespace",
  "class",
  "interface",
  "trait",
  "struct",
  "enum",
  "type",
  "impl",
  "constructor",
  "function",
  "method",
  "property",
  "field",
  "constant",
  "variable",
];

export const SYMBOL_KIND_BADGES: Readonly<Record<string, BadgeVariant>> = {
  class: "default",
  interface: "default",
  trait: "default",
  struct: "default",
  enum: "default",
  module: "secondary",
  namespace: "secondary",
  type: "secondary",
  unused: "warning",
};

export const SYMBOLS_TOOLSET: ToolsetRef = {
  name: "symbols",
  summary:
    "Find a name's definition, every place that uses it, and what a file depends on",
};
