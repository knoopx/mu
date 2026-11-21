import { definePlugin } from "../core/lib/plugin/manifest";
import { TOOLSET_ICON, TOOLSET_LIST_TOOL } from "./constants";
import {
  isToolsetTool,
  ToolsetRows,
  toolsetsPreviewOf,
} from "./components/ToolsetRows";
import { toolsetsExtension } from "./lib/extension";

export const toolsetsPlugin = definePlugin(
  "toolsets",
  {
    title: "Toolsets",
    summary: "Lists the app's tools by group, for the model to reach.",
    icon: TOOLSET_ICON,
    category: "agent",
  },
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
