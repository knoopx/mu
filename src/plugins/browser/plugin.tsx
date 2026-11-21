import { definePlugin } from "../core/lib/plugin/manifest";
import { browserBookmarksTool } from "./tools/browserBookmarks";
import { browserCloseTool } from "./tools/browserClose";
import { browserEvalTool } from "./tools/browserEval";
import { browserHistoryTool } from "./tools/browserHistory";
import { browserHtmlTool } from "./tools/browserHtml";
import { browserNavigateTool } from "./tools/browserNavigate";
import { browserOpenTool } from "./tools/browserOpen";
import { browserScreenshotTool } from "./tools/browserScreenshot";
import { browserTabsTool } from "./tools/browserTabs";
import { browserTextTool } from "./tools/browserText";

export const browserPlugin = definePlugin(
  "browser",
  {
    title: "Browser",
    summary: "Drives the tabs of the browser the human is looking at.",
    icon: "smartDisplay",
    category: "agent",
  },
  (app) => {
    app.tools.register(
      browserTabsTool,
      browserOpenTool,
      browserCloseTool,
      browserNavigateTool,
      browserTextTool,
      browserHtmlTool,
      browserEvalTool,
      browserScreenshotTool,
      browserBookmarksTool,
      browserHistoryTool,
    );
  },
);
