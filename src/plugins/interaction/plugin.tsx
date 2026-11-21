import { definePlugin } from "../core/lib/plugin/manifest";
import { INTERACTION_IDENTITY } from "./identity";
import { askUserCommand } from "./tools/askUser";
import { AskResultRows, isAskCommand } from "./components/AskResultRows";
import { askToolPreviewOf } from "./lib/preview";

export const interactionPlugin = definePlugin(
  "interaction",
  INTERACTION_IDENTITY,
  (app) => {
    app.commands.register(askUserCommand);

    app.log.rows({
      key: "ask",
      owns: isAskCommand,
      body: (item) => <AskResultRows item={item} />,
      preview: askToolPreviewOf,
    });
  },
);
