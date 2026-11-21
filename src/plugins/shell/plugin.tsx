import { definePlugin, type PanelSurface } from "../core/lib/plugin/manifest";
import { panelHints } from "../core/lib/composer/shortcuts";
import { toastPress } from "../core/lib/composer/panelActions";
import { SHELL_ICON, SHELL_KEY, SHELL_LABEL, SHELL_PLUGIN } from "./constants";
import { useShellPanel } from "./hooks/useShellPanel";
import { shellHistory } from "./lib/history";
import { shellRows, shellStatusText } from "./lib/rows";
import type { ShellPanelState } from "./types";

export const shellPlugin = definePlugin(
  SHELL_PLUGIN,
  {
    title: SHELL_LABEL,
    summary:
      "Runs command lines and streams each answer into the conversation log.",
    icon: SHELL_ICON,
    category: "session",
  },
  (app) => {
    const panel: PanelSurface<ShellPanelState> = {
      target: "shell",
      keybinding: SHELL_KEY,
      open: { type: "openPick", target: "shell" },

      choose: "run",

      deletes: "drop",

      use: (ctx) => useShellPanel(shellHistory, ctx),

      panel: (state, data) => {
        const rows = shellRows(state.runs, data.query);
        return {
          rows,

          tall: true,
          total: state.runs.length,
          status: {
            message: shellStatusText(
              state.runs.length,
              data.query,
              rows.length,
            ),
            hints: panelHints("shell"),
          },
          emptyText: "",
        };
      },

      // One line per visit: Enter runs the row the cursor stands on and hands the
      // composer back to the draft, so the run sits in the log and the band does
      // not stand over it. The chord opens the band again for the next line, and
      // the lines this folder ran are still there to be picked.
      pick: (row, state, actions) => {
        state.run(row.key);
        actions.close();
      },

      deleteRow: toastPress((state, key) => state.drop(key)),
    };
    app.composer.panel(panel);

    app.composer.command({
      name: "shell",
      description: "Run command lines and stream their answers into the log",
      icon: SHELL_ICON,
      target: "shell",
    });
  },
);
