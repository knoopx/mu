import { definePlugin } from "../core/lib/plugin/manifest";
import { TOOLSETS_IDENTITY } from "./identity";
import { TOOLSET_ICON, TOOLSET_LIST_TOOL } from "./constants";
import {
  isToolsetTool,
  ToolsetRows,
  toolsetsPreviewOf,
} from "./components/ToolsetRows";
import { toolsetsExtension } from "./lib/extension";

export const toolsetsPlugin = definePlugin(
  "toolsets",
  TOOLSETS_IDENTITY,
  (app) => {
    app.tools.mark(TOOLSET_LIST_TOOL, TOOLSET_ICON);

    app.extensions.register(toolsetsExtension(() => app.tools.toolsets()));

    app.log.rows({
      key: "toolsets",
      owns: isToolsetTool,
      body: (item) => <ToolsetRows item={item} />,
      preview: toolsetsPreviewOf,
    });
  },
);
