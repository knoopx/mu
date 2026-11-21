import { definePlugin } from "../core/lib/plugin/manifest";
import { WEB_FETCH_IDENTITY } from "./identity";
import { webFetchCommand } from "./tools/webFetch";
import { FetchedPage, isFetchCommand } from "./components/FetchedPage";
import { fetchPreviewOf } from "./lib/preview";

export const webFetchPlugin = definePlugin(
  "web-fetch",
  WEB_FETCH_IDENTITY,
  (app) => {
    app.commands.register(webFetchCommand);

    app.log.rows({
      key: "fetch",
      owns: isFetchCommand,
      body: (item) => <FetchedPage item={item} />,
      preview: fetchPreviewOf,
    });
  },
);
