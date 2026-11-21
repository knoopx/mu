export const GUARDED_COMMAND_TOOLS: readonly string[] = [
  "bash",
  "shell",
  "terminal",
  "exec",
  "run",
];

export const GUARDED_FILE_TOOLS: readonly string[] = [
  "write",
  "edit",
  "create",
  "multiedit",
  "notebook-edit",
];

// The one source a guard reads: the pipeline the `nu` call carries, parsed with
// the pipeline grammar. There is no second tool to map and no path to guess a
// grammar from.
export const NU_SNIPPET_INPUT_KEY = "snippet";
export const NU_SOURCE_LANGUAGE = "nu" as const;

export const BLOCK_REASON_PREFIX = "blocked(guardrails";

export const MAX_GUARDED_BYTES = 64 * 1024;

export const MAX_PANEL_HITS = 24;

export const GUARDRAILS_TEST_TOOL = "guardrails-test";
export const GUARDRAILS_FIXTURE_TOOL = "guardrails-fixture-update";
export const GUARDRAILS_COVERAGE_TOOL = "guardrails-coverage";
export const GUARDRAILS_LIST_TOOL = "guardrails-list";
export const GUARDRAILS_UPDATE_TOOL = "guardrails-update";
export const GUARDRAILS_PERMIT_TOOL = "guardrails-permit";

export const GUARDRAILS_DB_NAME = "guardrails.db";

export const MAX_TEST_FIXTURES = 400;

export const MAX_FIXTURES_PER_WRITE = 40;

export const MAX_RULES_PER_WRITE = 12;

export const COVERAGE_DEFAULT_DAYS = 7;
export const MAX_COVERAGE_FILES = 4_000;

export const MAX_TEST_ROWS = 60;
export const MAX_COVERAGE_ROWS = 40;
export const MAX_FIXTURE_ROWS = 40;
export const MAX_RULE_ROWS = 40;
export const MAX_REVISION_ROWS = 20;

export const RULE_MESSAGE_MAX = 600;

/** The three scopes the confirmation offers, in the person's own words. */
export const PERMIT_SCOPES = [
  "this time",
  "this session",
  "permanently",
] as const;

export const PERMIT_REASON_MAX = 400;

export const PERMIT_MESSAGE_CHARS = 220;

export const PANEL_REVISION_ROWS = 6;

export const REVISION_REASON_CHARS = 64;

export const PANEL_PANE_ROWS = 14;

export const BLOCK_MARK = `${BLOCK_REASON_PREFIX}/`;

export const SESSIONS_DIR_NAME = "sessions";
