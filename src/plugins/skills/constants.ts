import type { IconName } from "adwaita-gpuix";

export const SKILLS_PLUGIN = "skills";
export const SKILLS_LABEL = "Skills";
export const SKILLS_ICON: IconName = "library-books";

export const SKILLS_LIST_TOOL = "skills-list";
export const SKILLS_SEARCH_TOOL = "skills-search";
export const SKILLS_READ_TOOL = "skills-read";
export const SKILLS_GRAPH_TOOL = "skills-graph";
export const SKILLS_WRITE_TOOL = "skills-write";
export const SKILLS_FORGET_TOOL = "skills-forget";

export const SKILLS_DB_NAME = "skills.db";

export const INDEX_SKILL_MAX = 48;

export const INDEX_MAX_CHARS = 2_000;

export const SKILL_BODY_MAX = 24_000;

export const KNOWN_NAMES_MAX = 12;

export const SUMMARY_MAX = 400;

export const REASON_MAX = 500;

export const SEARCH_TERM_LIMIT = 12;

export const SEARCH_DEFAULT_LIMIT = 8;
export const SEARCH_MAX_LIMIT = 24;

export const SEARCH_WEIGHTS = [0, 12, 8, 2] as const;

export const OVERLAY_WEIGHTS = { name: 12, description: 8, body: 2 } as const;

export const SNIPPET_COLUMN = 3;

export const SNIPPET_WORDS = 14;

export const OVERLAY_SNIPPET_CHARS = 220;

export const PANEL_ROWS_CAP = 60;

export const ANSWER_ROWS = 12;

export const EDGE_ROWS = 40;

export const PANEL_PREVIEW_LINES = 32;

export const MAX_REVISION_ROWS = 20;

export const PANEL_REVISION_ROWS = 6;

export const REVISION_LINE_CHARS = 64;

export const PANEL_PANE_ROWS = 14;

export const RELATED_LIMIT = 12;

export const MENTION_NAME_MIN_LENGTH = 2;

export const NEIGHBOURS_SHOWN = 8;
