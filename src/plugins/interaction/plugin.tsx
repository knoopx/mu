import { definePlugin } from "../core/lib/plugin/manifest";
import { askUserTool } from "./tools/askUser";
import { AskResultRows, isAskTool } from "./components/AskResultRows";
import { askToolPreviewOf } from "./lib/preview";

export const interactionPlugin = definePlugin(
  "interaction",
  {
    title: "Questions",
    summary: "Asks you a question with choices, and waits for your answer.",
    icon: "forum",
    category: "agent",
  },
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
