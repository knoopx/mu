import { definePlugin } from "../core/lib/plugin/manifest";
import {
  DuckdbToolRows,
  duckdbChipsFor,
  duckdbPreviewOf,
  isDuckdbTool,
} from "./components/DuckdbToolRows";
import { duckdbExtension } from "./lib/duckdbExtension";
import { duckdbTool } from "./tools/duckdb";
import { DUCKDB_TOOL } from "./constants";

export const duckdbPlugin = definePlugin(
  "duckdb",
  {
    title: "DuckDB",
    summary:
      "Runs SQL against the session's database, which later calls reuse.",
    icon: "database",
    category: "project",
  },
  (app) => {
    app.tools.register(duckdbTool);

    app.extensions.register(duckdbExtension);

    app.log.rows({
      key: "duckdb",
      owns: isDuckdbTool,
      body: (item) => <DuckdbToolRows item={item} />,
      preview: duckdbPreviewOf,
      chips: duckdbChipsFor,
      tone: (item) => (item.status === "error" ? "failure" : "answer"),
    });
  },
);
