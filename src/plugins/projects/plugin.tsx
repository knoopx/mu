import { definePlugin, type PanelSurface } from "../core/lib/plugin/manifest";
import { PROJECTS_IDENTITY } from "./identity";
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
  PROJECTS_IDENTITY,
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
        void openProjectWindow(row.key)
          .then((result) => {
            actions.toast(projectWindowNotice(result));
            if (result.ok) actions.close();
          })
          .catch((error: unknown) => {
            actions.toast(
              projectWindowNotice({
                ok: false,
                error: error instanceof Error ? error.message : String(error),
              }),
            );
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
