import type { IconName } from "adwaita-gpuix";
import type { ToolsetRef } from "../core/lib/plugin/toolsets";

export const MEMORY_PLUGIN = "memory";
export const MEMORY_ICON: IconName = "psychology";

export const MEMORY_CATALOG_TOOL = "memory-catalog";
export const MEMORY_SEARCH_TOOL = "memory-search";
export const MEMORY_GET_TOOL = "memory-get";
export const MEMORY_ADD_TOOL = "memory-add";
export const MEMORY_UPDATE_TOOL = "memory-update";
export const MEMORY_FORGET_TOOL = "memory-forget";
export const MEMORY_HISTORY_TOOL = "memory-history";

export const MEMORY_TOOL_NAMES: readonly string[] = [
  MEMORY_CATALOG_TOOL,
  MEMORY_SEARCH_TOOL,
  MEMORY_GET_TOOL,
  MEMORY_ADD_TOOL,
  MEMORY_UPDATE_TOOL,
  MEMORY_FORGET_TOOL,
  MEMORY_HISTORY_TOOL,
];

export const MEMORY_LABEL = "Memory";

export const MEMORY_DB_NAME = "memory.db";

export const SUMMARY_MAX = 400;

export const DETAILS_MAX = 16_000;

export const REASON_MAX = 500;

export const NAME_MAX = 80;

export const TAG_LIMIT = 20;
export const TAG_MAX = 40;

export const LINK_LIMIT = 30;
export const REL_MAX = 60;

export const ATTRIBUTE_LIMIT = 12;
export const LABEL_MAX = 40;
export const ATTRIBUTE_MAX = 200;

export const HISTORY_ROWS = 4;
export const TRAIL_ROWS = 3;

export const DEFAULT_RESULT_LIMIT = 20;
export const MAX_RESULT_LIMIT = 100;

export const SEARCH_TERM_LIMIT = 12;

export const FILTER_TOKEN_MIN_LENGTH = 2;

export const ANSWER_ROWS = 10;

export const CATALOG_MAX_CHARS = 3_900;

export const PANEL_ROWS_CAP = 60;

export const PANEL_REVISION_ROWS = 6;

export const PANEL_PANE_ROWS = 16;

export const REVISION_REASON_CHARS = 64;

export const TEXT_ICON: IconName = "article";
export const CHANGE_ICON: IconName = "difference";

export const MEMORY_TOOLSET: ToolsetRef = {
  name: "memory",
  summary:
    "Remember what this project knows between sessions, and list, search, read, write and forget the records",
};
