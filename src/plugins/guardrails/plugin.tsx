import { definePlugin, type PanelSurface } from "../core/lib/plugin/manifest";
import { bandFactsOf, bandPanelView } from "../core/lib/composer/panelView";
import { keyOf, modsOf } from "../core/lib/ui/keyEvents";
import { GuardrailRulePane } from "./components/GuardrailRulePane";
import { DESCEND_WORD, matchLevelKey } from "./lib/shortcuts";
import { PANEL_PANE_ROWS } from "./constants";
import { useGuardrailsPanel } from "./hooks/useGuardrails";
import type { GuardrailsPanelApi } from "./types";
import { guardrailsExtension } from "./lib/guardrailsExtension";
import { guardrailsCoverageTool } from "./tools/guardrailsCoverage";
import { guardrailsFixtureUpdateTool } from "./tools/guardrailsFixtureUpdate";
import { guardrailsListTool } from "./tools/guardrailsList";
import { guardrailsPermitTool } from "./tools/guardrailsPermit";
import { guardrailsUpdateTool } from "./tools/guardrailsUpdate";
import { guardrailsTestTool } from "./tools/guardrailsTest";
import {
  GuardrailsToolRows,
  guardrailsChipsOf,
  guardrailsToolPreviewOf,
  isGuardrailsTool,
} from "./components/GuardrailsToolRows";
import {
  GuardrailBlockRows,
  guardrailBlockOf,
} from "./components/GuardrailBlockRows";

export const guardrailsPlugin = definePlugin(
  "guardrails",
  {
    title: "Guardrails",
    summary: "Stops a tool call before it runs, by the rules you arm.",
    icon: "shield",
    category: "safety",
  },
  (app) => {
    app.tools.register(
      guardrailsTestTool,
      guardrailsFixtureUpdateTool,
      guardrailsCoverageTool,
      guardrailsListTool,
      guardrailsUpdateTool,
      guardrailsPermitTool,
    );

    app.extensions.register(guardrailsExtension);

    app.log.rows({
      key: "guardrails",
      owns: isGuardrailsTool,
      body: (item) => <GuardrailsToolRows item={item} />,
      preview: guardrailsToolPreviewOf,
      chips: guardrailsChipsOf,
    });

    app.log.block({
      tone: "failure",
      replacesAnswer: true,
      draw: (item) => {
        const hit = guardrailBlockOf(item);
        return hit === null ? null : <GuardrailBlockRows hit={hit} />;
      },
    });

    const panel: PanelSurface<GuardrailsPanelApi> = {
      target: "guardrails",
      keybinding: "composer.guardrails",
      open: { type: "openPick", target: "guardrails" },
      choose: "arm",

      descend: DESCEND_WORD,
      deletes: "remove",
      use: (ctx) =>
        useGuardrailsPanel({
          query: ctx.query,
          open: ctx.open,
          windowWidth: ctx.windowWidth,
          clearQuery: ctx.actions.clearQuery,
        }),

      panel: (state, data) =>
        bandPanelView(bandFactsOf(state, "guardrails"), data, (cursor) => ({
          placeholder: state.placeholder,
          ...(state.level === "rules"
            ? {
                rowsForFit: PANEL_PANE_ROWS,
                previewNode: (
                  <GuardrailRulePane {...state.panePropsOf(cursor)} />
                ),

                cursor: state.cursorOf(cursor),
              }
            : {}),

          onKey: (event) =>
            state.runKey(
              matchLevelKey(state.level, keyOf(event), modsOf(event)),
            ),
        })),

      pick: (row, state, actions) => {
        if (actions.intent === "complete") {
          state.openDomain(row.key);
          return;
        }
        actions.toast(state.toggle(row.key));
      },

      deleteRow: (row, state, actions) => {
        actions.toast(state.remove(row.key));
      },
    };
    app.composer.panel(panel);

    app.composer.command({
      name: "guardrails",
      description: "Arm the guardrail domains",
      icon: "shield",
      target: "guardrails",
    });
  },
);
