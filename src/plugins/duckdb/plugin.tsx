import { definePlugin } from "../core/lib/plugin/manifest";
import { DUCKDB_IDENTITY } from "./identity";
import {
  DuckdbToolRows,
  duckdbChipsFor,
  duckdbPreviewOf,
  isDuckdbTool,
} from "./components/DuckdbToolRows";
import { duckdbExtension } from "./lib/duckdbExtension";
import { duckdbTool } from "./tools/duckdb";

export const duckdbPlugin = definePlugin("duckdb", DUCKDB_IDENTITY, (app) => {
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
});
