import { definePlugin, type PanelSurface } from "../core/lib/plugin/manifest";
import { SYMBOLS_IDENTITY } from "./identity";
import { listPanelView } from "../core/lib/composer/panelView";
import { keyOf, modsOf } from "../core/lib/ui/keyEvents";
import { useSymbolPanel } from "./hooks/useSymbolPanel";
import {
  isSymbolsCommand,
  SymbolToolRows,
  symbolsChipsOf,
  symbolsToolPreviewOf,
} from "./components/SymbolToolRows";
import { symbolsDependenciesCommand } from "./tools/symbolsDependencies";
import { symbolsFindCommand } from "./tools/symbolsFind";
import { symbolsOutlineCommand } from "./tools/symbolsOutline";
import { symbolsReferencesCommand } from "./tools/symbolsReferences";
import { matchLevelKey } from "./lib/shortcuts";
import { PANEL_LIST_WIDTH, PANEL_MARK } from "./constants";
import type { SymbolsPanelApi } from "./types";

export const symbolsPlugin = definePlugin(
  "symbols",
  SYMBOLS_IDENTITY,
  (app) => {
    app.commands.register(
      symbolsOutlineCommand,
      symbolsFindCommand,
      symbolsReferencesCommand,
      symbolsDependenciesCommand,
    );

    app.log.rows({
      key: "symbols",
      owns: isSymbolsCommand,
      body: (item) => <SymbolToolRows item={item} />,
      preview: symbolsToolPreviewOf,
      chips: symbolsChipsOf,
    });

    const panel: PanelSurface<SymbolsPanelApi> = {
      target: "symbols",
      keybinding: "composer.symbols",
      open: { type: "openPick", target: "symbols" },
      choose: "read",
      use: (ctx) =>
        useSymbolPanel({
          cwd: ctx.cwd,
          query: ctx.query,
          open: ctx.open,
          onInstruction: ctx.actions.sendInstruction,
          clearQuery: ctx.actions.clearQuery,
        }),

      panel: (state, data) =>
        listPanelView(
          {
            target: "symbols",
            rows: state.rows,
            total: state.total,
            statusText: state.statusText,
            emptyText: state.emptyText,
            error: state.error,
            keys: state.keys,
            previewOf: state.previewRow,
          },
          data,

          (cursor) => ({
            tall: true,
            listWidth: PANEL_LIST_WIDTH,
            placeholder: state.placeholder,
            busy: state.busy,
            ...(state.busyText === undefined
              ? {}
              : { busyText: state.busyText }),
            onKey: (event) =>
              state.runKey(
                matchLevelKey(state.level, keyOf(event), modsOf(event)),
                cursor,
              ),
          }),
        ),

      pick: (row, state, actions) => {
        const asked = state.askRow(row.key);
        if (asked === "") {
          actions.toast("That row is no longer in the index");
          return;
        }
        actions.toast(asked);
        actions.close();
      },
    };
    app.composer.panel(panel);

    app.composer.command({
      name: "symbols",
      description: "Jump to a definition — search the project's symbols",
      icon: PANEL_MARK,
      target: "symbols",
    });
  },
);
