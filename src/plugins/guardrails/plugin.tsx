import { definePlugin, type PanelSurface } from "../core/lib/plugin/manifest";
import { GUARDRAILS_IDENTITY } from "./identity";
import { bandFactsOf, bandPanelView } from "../core/lib/composer/panelView";
import { GuardrailBlockRows, externalBlockOf } from "./components/GuardrailBlockRows";
import { ProgramPane } from "./components/ProgramPane";
import {
  useGuardrailsPanel,
  type GuardrailsPanelState,
} from "./hooks/useGuardrails";
import { guardrailsExtension } from "./lib/guardrailsExtension";

export const guardrailsPlugin = definePlugin(
  "guardrails",
  GUARDRAILS_IDENTITY,
  (app) => {
    app.extensions.register(guardrailsExtension);

    // A program refused at the gate says so in the tool's own words.
    app.log.block({
      tone: "failure",
      replacesAnswer: true,
      draw: (item) => {
        const reason = externalBlockOf(item);
        return reason === "" ? null : <GuardrailBlockRows reason={reason} />;
      },
    });

    const panel: PanelSurface<GuardrailsPanelState> = {
      target: "guardrails",
      keybinding: "composer.guardrails",
      open: { type: "openPick", target: "guardrails" },
      choose: "flip",
      deletes: "clear",
      use: (ctx) =>
        useGuardrailsPanel({
          query: ctx.query,
          open: ctx.open,
          windowWidth: ctx.windowWidth,
          clearQuery: ctx.actions.clearQuery,
        }),
      panel: (state, data) =>
        bandPanelView(bandFactsOf(state, "guardrails"),
          data,
          (cursor) => ({
            placeholder: state.placeholder,
            previewNode: (
              <ProgramPane
                entry={state.paneOf(cursor).entry}
                emptyText={state.emptyText}
              />
            ),
          }),
        ),
      pick: (row, state, actions) => {
        actions.toast(state.flip(row.key));
      },
      deleteRow: (row, state, actions) => {
        actions.toast(state.remove(row.key));
      },
    };
    app.composer.panel(panel);

    app.composer.command({
      name: "guardrails",
      description: "Read the programs you allowed or refused",
      icon: "shield",
      target: "guardrails",
    });
  },
);