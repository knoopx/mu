import { definePlugin } from "../core/lib/plugin/manifest";
import { WEB_FETCH_IDENTITY } from "./identity";
import { webFetchTool } from "./tools/webFetch";
import { FetchedPage, isFetchTool } from "./components/FetchedPage";
import { fetchPreviewOf } from "./lib/preview";

export const webFetchPlugin = definePlugin(
  "web-fetch",
  WEB_FETCH_IDENTITY,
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
