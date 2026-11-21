import { definePlugin } from "../core/lib/plugin/manifest";
import { webFetchTool } from "./tools/webFetch";
import { FetchedPage, isFetchTool } from "./components/FetchedPage";
import { fetchPreviewOf } from "./lib/preview";

export const webFetchPlugin = definePlugin(
  "web-fetch",
  {
    title: "Web fetch",
    summary: "Reads a web page and returns its text.",
    icon: "public",
    category: "agent",
  },
  (app) => {
    app.tools.register(webFetchTool);

    app.log.rows({
      key: "fetch",
      owns: isFetchTool,
      body: (item) => <FetchedPage item={item} />,
      preview: fetchPreviewOf,
    });
  },
);
