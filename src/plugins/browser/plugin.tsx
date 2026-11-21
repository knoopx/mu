import { definePlugin } from "../core/lib/plugin/manifest";
import { BROWSER_IDENTITY } from "./identity";
import { browserBookmarksCommand } from "./tools/browserBookmarks";
import { browserCloseCommand } from "./tools/browserClose";
import { browserEvalCommand } from "./tools/browserEval";
import { browserHistoryCommand } from "./tools/browserHistory";
import { browserHtmlCommand } from "./tools/browserHtml";
import { browserNavigateCommand } from "./tools/browserNavigate";
import { browserOpenCommand } from "./tools/browserOpen";
import { browserScreenshotCommand } from "./tools/browserScreenshot";
import { browserTabsCommand } from "./tools/browserTabs";
import { browserTextCommand } from "./tools/browserText";

export const browserPlugin = definePlugin(
  "browser",
  BROWSER_IDENTITY,
  (app) => {
    app.commands.register(
      browserTabsCommand,
      browserOpenCommand,
      browserCloseCommand,
      browserNavigateCommand,
      browserTextCommand,
      browserHtmlCommand,
      browserEvalCommand,
      browserScreenshotCommand,
      browserBookmarksCommand,
      browserHistoryCommand,
    );
  },
);
