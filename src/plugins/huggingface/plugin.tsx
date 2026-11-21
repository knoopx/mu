import { definePlugin } from "../core/lib/plugin/manifest";
import { HUGGINGFACE_IDENTITY } from "./identity";
import { HUB_ROWS, isHubTool } from "./components/ModelRows";
import { hfFetchTool } from "./tools/hfFetch";
import { hfSearchTool } from "./tools/hfSearch";

export const huggingFacePlugin = definePlugin(
  "huggingface",
  HUGGINGFACE_IDENTITY,
  (app) => {
    app.tools.register(hfSearchTool, hfFetchTool);

    app.log.rows({ key: "huggingface", owns: isHubTool, ...HUB_ROWS });
  },
);
