import type { PluginIdentity } from "../core/lib/plugin/manifest";

export const DUCKDB_IDENTITY: PluginIdentity = {
  title: "DuckDB",
  summary: "Runs SQL against the session's database, which later calls reuse.",
  icon: "database",
  category: "project",
};
