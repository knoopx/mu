import { definePlugin, type PanelSurface } from "../core/lib/plugin/manifest";
import { MEMORY_IDENTITY } from "./identity";
import { bandFactsOf, bandPanelView } from "../core/lib/composer/panelView";
import { toastPress } from "../core/lib/composer/panelActions";
import { MEMORY_ICON, MEMORY_PLUGIN } from "./constants";
import {
  MemoryToolRows,
  memoryChipsFor,
  memoryPreviewOf,
} from "./components/MemoryToolRows";
import { MemoryRecordPane } from "./components/MemoryRecordPane";
import { useMemoryPanel, type MemoryPanelApi } from "./hooks/useMemoryPanel";
import { PANEL_PANE_ROWS } from "./constants";
import { memoryExtension } from "./lib/memoryExtension";
import { memoryStore } from "./lib/store";
import {
  MEMORY_SKILL,
  MEMORY_SKILL_DESCRIPTION,
  MEMORY_SKILL_NAME,
} from "./lib/skill";
import { isMemoryCommand } from "./lib/view";
import { memoryAddCommand } from "./tools/memoryAdd";
import { memoryCatalogCommand } from "./tools/memoryCatalog";
import { memoryForgetCommand } from "./tools/memoryForget";
import { memoryGetCommand } from "./tools/memoryGet";
import { memoryGraphCommand } from "./tools/memoryGraph";
import { memoryHistoryCommand } from "./tools/memoryHistory";
import { memorySearchCommand } from "./tools/memorySearch";
import { memoryUpdateCommand } from "./tools/memoryUpdate";

export const memoryPlugin = definePlugin(
  MEMORY_PLUGIN,
  MEMORY_IDENTITY,
  (app) => {
    app.commands.register(
      memoryCatalogCommand,
      memorySearchCommand,
      memoryGetCommand,
      memoryAddCommand,
      memoryUpdateCommand,
      memoryForgetCommand,
      memoryHistoryCommand,
      memoryGraphCommand,
    );

    // The pages a build ships live in plugin code, not in the file. The store
    // reads them as records it refuses to change, so one index and one search
    // reach both the pages and the records.
    memoryStore.setSources(app.memory.sources);

    app.memory.register({
      name: MEMORY_SKILL_NAME,
      description: MEMORY_SKILL_DESCRIPTION,
      body: MEMORY_SKILL,
    });

    app.extensions.register(memoryExtension);

    app.log.rows({
      key: "memory",
      owns: isMemoryCommand,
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
        "Review what this project and you have remembered — records, kinds, links, skill pages",
      icon: MEMORY_ICON,
      target: "memories",
    });
  },
);
