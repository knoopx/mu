import { definePlugin } from "../core/lib/plugin/manifest";
import { HUGGINGFACE_IDENTITY } from "./identity";
import { HUB_ROWS, isHubCommand } from "./components/ModelRows";
import { hfFetchCommand } from "./tools/hfFetch";
import { hfSearchCommand } from "./tools/hfSearch";

export const huggingFacePlugin = definePlugin(
  "huggingface",
  HUGGINGFACE_IDENTITY,
  (app) => {
    app.commands.register(hfSearchCommand, hfFetchCommand);

    app.log.rows({ key: "huggingface", owns: isHubCommand, ...HUB_ROWS });
  },
);
