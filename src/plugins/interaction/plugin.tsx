import { definePlugin } from "../core/lib/plugin/manifest";
import { INTERACTION_IDENTITY } from "./identity";
import { askUserTool } from "./tools/askUser";
import { AskResultRows, isAskTool } from "./components/AskResultRows";
import { askToolPreviewOf } from "./lib/preview";

export const interactionPlugin = definePlugin(
  "interaction",
  INTERACTION_IDENTITY,
  (app) => {
    app.tools.register(askUserTool);

    app.log.rows({
      key: "ask",
      owns: isAskTool,
      body: (item) => <AskResultRows item={item} />,
      preview: askToolPreviewOf,
    });
  },
);
