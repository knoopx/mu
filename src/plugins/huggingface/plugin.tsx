import { definePlugin } from "../core/lib/plugin/manifest";
import { HUB_ROWS, isHubTool } from "./components/ModelRows";
import { hfFetchTool } from "./tools/hfFetch";
import { hfSearchTool } from "./tools/hfSearch";

export const huggingFacePlugin = definePlugin(
  "huggingface",
  {
    title: "Hugging Face",
    summary:
      "Compares Hugging Face models by licence, downloads, size and task.",
    icon: "autoAwesome",
    category: "project",
  },
  (app) => {
    app.tools.register(hfSearchTool, hfFetchTool);

    app.log.rows({ key: "huggingface", owns: isHubTool, ...HUB_ROWS });
  },
);
