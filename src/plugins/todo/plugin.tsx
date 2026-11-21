import {
  definePlugin,
  type PanelSurface,
  type PanelView,
} from "../core/lib/plugin/manifest";
import { bandFactsOf, bandPanelView } from "../core/lib/composer/panelView";
import {
  DRAFT_PLACEHOLDER,
  TODO_ICON,
  TODO_LABEL,
  TODO_PANEL_KEY,
  TODO_PLUGIN,
  TODO_TARGET,
} from "./constants";
import { useTodoPanel, type TodoPanelApi } from "./hooks/useTodoPanel";
import { TODO_COMPOSE_HINTS } from "./lib/shortcuts";
import { draftStatusText } from "./lib/status";
import { todoAddTool, todoDropTool, todosTool } from "./tools/todos";

// The band's `ctrl+n` stands a composer of its own, the shape the root composer
// has: one empty line of its own with a status row under it, no list and no
// cursor. The words typed there are the todo, and Enter writes them into the
// file the list reads.
const draftView = (state: TodoPanelApi): PanelView => ({
  rows: [],

  placeholder: DRAFT_PLACEHOLDER,

  status: { message: draftStatusText(), hints: [...TODO_COMPOSE_HINTS] },

  // The draft composer answers its own `ctrl+n` too: the press stands a new
  // line, and the window starts no session behind it.
  onKey: (event) => state.runKey(event),
});

export const todoPlugin = definePlugin(
  TODO_PLUGIN,
  {
    title: TODO_LABEL,
    summary:
      "Holds the run's todos in one file, and writes a line on a keystroke.",
    icon: TODO_ICON,
    category: "project",
  },
  (app) => {
    app.tools.register(todosTool, todoAddTool, todoDropTool);

    // The list is the file: a line opening with a dash is a todo, and so is an
    // annotation such as `FIX:`, and the panel writes into the same file the
    // person reads.
    const panel: PanelSurface<TodoPanelApi> = {
      target: TODO_TARGET,
      keybinding: TODO_PANEL_KEY,
      open: { type: "openPick", target: TODO_TARGET },

      choose: "work on",
      deletes: "drop",

      use: (ctx) => useTodoPanel(ctx),

      compose: {
        placeholder: DRAFT_PLACEHOLDER,
        status: draftStatusText(),
        keys: TODO_COMPOSE_HINTS,

        submit: (text, state) => state.addTyped(text),
      },

      panel: (state, data) =>
        data.mode.kind === "compose"
          ? draftView(state)
          : bandPanelView(bandFactsOf(state, TODO_TARGET), data, () => ({
              placeholder: state.placeholder,

              // The band answers its own `ctrl+n` by standing the draft
              // composer, so the list never wears a draft row.
              onKey: (event) => state.runKey(event),
            })),

      // One press sends the todo to the session and steps the list aside, so the
      // person watches the work in the log instead of pressing Enter again.
      pick: (row, state, actions) => {
        const notice = state.work(row.key);
        if (notice === "") {
          actions.toast("that todo is no longer in the file");
          return;
        }

        actions.toast(notice);
        actions.close();
      },

      deleteRow: (row, state, actions) => {
        void state.drop(row.key).then((notice) => actions.toast(notice));
      },
    };
    app.composer.panel(panel);

    app.composer.command({
      name: "todos",
      description: "Work the run's to-do list — one line per todo in TODO.md",
      icon: TODO_ICON,
      target: TODO_TARGET,
    });
  },
);
