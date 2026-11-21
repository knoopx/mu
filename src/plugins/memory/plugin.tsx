import { definePlugin, type PanelSurface } from "../core/lib/plugin/manifest";
import { bandFactsOf, bandPanelView } from "../core/lib/composer/panelView";
import { toastPress } from "../core/lib/composer/panelActions";
import { MEMORY_ICON, MEMORY_LABEL, MEMORY_PLUGIN } from "./constants";
import {
  MemoryToolRows,
  memoryChipsFor,
  memoryPreviewOf,
} from "./components/MemoryToolRows";
import { MemoryRecordPane } from "./components/MemoryRecordPane";
import { useMemoryPanel, type MemoryPanelApi } from "./hooks/useMemoryPanel";
import { PANEL_PANE_ROWS } from "./constants";
import { memoryExtension } from "./lib/memoryExtension";
import {
  MEMORY_SKILL,
  MEMORY_SKILL_DESCRIPTION,
  MEMORY_SKILL_NAME,
} from "./lib/skill";
import { isMemoryTool } from "./lib/view";
import { memoryAddTool } from "./tools/memoryAdd";
import { memoryCatalogTool } from "./tools/memoryCatalog";
import { memoryForgetTool } from "./tools/memoryForget";
import { memoryGetTool } from "./tools/memoryGet";
import { memoryHistoryTool } from "./tools/memoryHistory";
import { memorySearchTool } from "./tools/memorySearch";
import { memoryUpdateTool } from "./tools/memoryUpdate";

export const memoryPlugin = definePlugin(
  MEMORY_PLUGIN,
  {
    title: MEMORY_LABEL,
    summary: "Remembers what the project knows, between sessions.",
    icon: MEMORY_ICON,
    category: "project",
  },
  (app) => {
    app.tools.register(
      memoryCatalogTool,
      memorySearchTool,
      memoryGetTool,
      memoryAddTool,
      memoryUpdateTool,
      memoryForgetTool,
      memoryHistoryTool,
    );

    app.skills.register({
      name: MEMORY_SKILL_NAME,
      description: MEMORY_SKILL_DESCRIPTION,
      body: MEMORY_SKILL,
    });

    app.extensions.register(memoryExtension);

    app.log.rows({
      key: "memory",
      owns: isMemoryTool,
      body: (item) => <MemoryToolRows item={item} />,
      preview: memoryPreviewOf,
      chips: memoryChipsFor,
    });

    const panel: PanelSurface<MemoryPanelApi> = {
      target: "memories",
      keybinding: "composer.memories",
      open: { type: "openPick", target: "memories" },

      deletes: "forget",
      use: (ctx) => useMemoryPanel(ctx),

      panel: (state, data) =>
        bandPanelView(bandFactsOf(state, "memories"), data, (cursor) => ({
          rowsForFit: PANEL_PANE_ROWS,
          previewNode: <MemoryRecordPane {...state.panePropsOf(cursor)} />,

          cursor: state.cursorOf(cursor),
        })),
      deleteRow: toastPress((state, key) => state.drop(key)),
    };
    app.composer.panel(panel);

    app.composer.command({
      name: MEMORY_PLUGIN,
      description:
        "Review what this project and you have remembered — records, kinds, links",
      icon: MEMORY_ICON,
      target: "memories",
    });
  },
);
