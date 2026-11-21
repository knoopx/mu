import { definePlugin, type PanelSurface } from "../core/lib/plugin/manifest";
import { panelHints } from "../core/lib/composer/shortcuts";
import { useProjectsPanel } from "./hooks/useProjectsPanel";
import {
  projectRows,
  projectStatusText,
  projectsEmptyText,
} from "./lib/projectRows";
import { openProjectWindow, projectWindowNotice } from "./lib/openProject";
import type { ProjectsPanelApi } from "./types";

export const projectsPlugin = definePlugin(
  "projects",
  {
    title: "Projects",
    summary: "Opens a new window for a folder you have worked in.",
    icon: "folder",
    category: "session",
  },
  (app) => {
    const panel: PanelSurface<ProjectsPanelApi> = {
      target: "projects",
      keybinding: "composer.projects",
      open: { type: "openPick", target: "projects" },
      choose: "open",
      use: (ctx) => useProjectsPanel(ctx.open),
      panel: (state, data) => {
        const rows = projectRows(state.projects, data.query, data.cwd);
        return {
          rows,

          tall: true,
          total: state.projects.length,
          status: {
            message: projectStatusText(
              state.projects.length,
              data.query,
              rows.length,
            ),
            hints: panelHints("projects"),
          },
          busy: state.loading && rows.length === 0,
          busyText: "Reading the session store…",
          error: state.error ?? undefined,
          emptyText: projectsEmptyText(data.query),
        };
      },

      pick: (row, _state, actions) => {
        void openProjectWindow(row.key).then((result) => {
          actions.toast(projectWindowNotice(result));
          if (result.ok) actions.close();
        });
      },
    };
    app.composer.panel(panel);

    app.composer.command({
      name: "projects",
      description: "Open another folder in a new window",
      icon: "folder",
      target: "projects",
    });
  },
);
