import type { ToolsetRef } from "../core/lib/plugin/toolsets";

export const BROWSER_TABS_TOOL = "browser-tabs";
export const BROWSER_OPEN_TOOL = "browser-open";
export const BROWSER_CLOSE_TOOL = "browser-close";
export const BROWSER_NAVIGATE_TOOL = "browser-navigate";
export const BROWSER_TEXT_TOOL = "browser-text";
export const BROWSER_HTML_TOOL = "browser-html";
export const BROWSER_EVAL_TOOL = "browser-eval";
export const BROWSER_SCREENSHOT_TOOL = "browser-screenshot";
export const BROWSER_BOOKMARKS_TOOL = "browser-bookmarks";
export const BROWSER_HISTORY_TOOL = "browser-history";

export const BRUVTAB_BINARY = "bruvtab";
export const SQLITE_BINARY = "sqlite3";

export const FIREFOX_FLAG = "--firefox";
export const JSON_FLAG = "-j";
export const PLAYING_FLAG = "--playing";
export const MUTED_FLAG = "--muted";

export const BRUVTAB_TIMEOUT_MS = 20_000;
export const SQLITE_TIMEOUT_MS = 20_000;

export const MAX_COMMAND_OUTPUT_BYTES = 16 * 1024 * 1024;

export const DEFAULT_TAB_LIMIT = 50;
export const MAX_TAB_LIMIT = 200;

export const DEFAULT_PAGE_CHARS = 4_000;
export const MIN_PAGE_CHARS = 200;
export const MAX_PAGE_CHARS = 40_000;

export const DEFAULT_PLACES_LIMIT = 25;
export const MAX_PLACES_LIMIT = 50;

export const DEFAULT_SCREENSHOT_NAME = "browser-screenshot.png";

export const MAX_URL_CHARS = 2_000;
export const MAX_EXPRESSION_CHARS = 4_000;
export const MAX_TARGET_CHARS = 200;
export const MAX_VALUE_CHARS = 12_000;

export const ANSWER_TITLE_CHARS = 60;
export const ANSWER_URL_CHARS = 90;
export const MAX_TABS_PER_READ = 10;

export const WINDOWS_EPOCH_OFFSET_SEC = 11_644_473_600;
export const EPOCH_UNIX_MIN_SEC = 946_684_800;
export const EPOCH_WINDOW_SEC = 63_072_000;

export const BROWSER_TOOLSET: ToolsetRef = {
  name: "browser",
  summary: "Read and drive the tabs, bookmarks and history of the live browser",
};
