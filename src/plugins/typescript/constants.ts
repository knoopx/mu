import type { IconName } from "adwaita-gpuix";

export const TYPESCRIPT_ICON: IconName = "code";

export const SCRIPT_ICON: IconName = "playCircle";

export const PACKAGE_FILE = "package.json";

export const MAX_SCRIPT_COMMANDS = 24;

export const SCRIPT_COMMAND_NAMESPACE = "nodejs";

export const PRETTIER_BINARY = "prettier";
export const PRETTIER_ARGS = ["--write"];

export const TSC_BINARY = "tsc";
export const TSC_ARGS = ["--noEmit"];

export const TSCONFIG_FILE = "tsconfig.json";
export const TSC_CONFIG_ARGS = ["--showConfig", "-p", TSCONFIG_FILE];

export const FORMATTABLE: readonly string[] = [
  "js",
  "jsx",
  "ts",
  "tsx",
  "mjs",
  "cjs",
  "json",
  "jsonc",
  "json5",
  "css",
  "scss",
  "less",
  "html",
  "md",
  "mdx",
  "yaml",
  "yml",
  "graphql",
  "gql",
  "vue",
  "hbs",
  "handlebars",
];

export const TYPEABLE: readonly string[] = ["ts", "tsx", "js", "jsx"];

export const PRETTIER_FILE_TIMEOUT_MS = 5_000;
export const PRETTIER_BUDGET_MS = 10_000;

export const TSC_CONFIG_TIMEOUT_MS = 5_000;
export const TSC_FILE_TIMEOUT_MS = 25_000;
export const TSC_BUDGET_MS = 40_000;

export const MAX_REPORT_LINES = 30;

// `noEmit` is already on the line, and `paths` is the one setting a command
// line cannot carry, so the check reads that map itself.
export const CONFIG_FILE_ONLY_OPTIONS: readonly string[] = ["noEmit", "paths"];
