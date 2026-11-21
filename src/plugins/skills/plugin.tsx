import { definePlugin, type PanelSurface } from "../core/lib/plugin/manifest";
import { panelIndex } from "../core/lib/composer/mode";
import { bandFactsOf, bandPanelView } from "../core/lib/composer/panelView";
import { toastPress } from "../core/lib/composer/panelActions";
import { SkillPagePane } from "./components/SkillPagePane";
import { SkillsToolRows } from "./components/SkillsToolRows";
import {
  PANEL_PANE_ROWS,
  SKILLS_ICON,
  SKILLS_LABEL,
  SKILLS_PLUGIN,
} from "./constants";
import { useSkillsPanel, type SkillsPanelApi } from "./hooks/useSkillsPanel";
import { skillsExtension } from "./lib/extension";
import { SkillStore } from "./lib/store";
import { skillsChipsFor, skillsPreviewOf } from "./lib/view";
import { isSkillsTool } from "./types";
import { skillsForgetTool } from "./tools/skillsForget";
import { skillsGraphTool } from "./tools/skillsGraph";
import { skillsListTool } from "./tools/skillsList";
import { skillsReadTool } from "./tools/skillsRead";
import { skillsSearchTool } from "./tools/skillsSearch";
import { skillsWriteTool } from "./tools/skillsWrite";

export const skillsPlugin = definePlugin(
  SKILLS_PLUGIN,
  {
    title: SKILLS_LABEL,
    summary: "Shows the skills this build carries, and flags the stale ones.",
    icon: SKILLS_ICON,
    category: "agent",
  },
  (app) => {
    const store = new SkillStore(app.skills.sources);

    app.tools.register(
      skillsListTool(store),
      skillsSearchTool(store),
      skillsReadTool(store),
      skillsGraphTool(store),
      skillsWriteTool(store),
      skillsForgetTool(store),
    );

    app.log.rows({
      key: "skills",
      owns: isSkillsTool,
      body: (item) => <SkillsToolRows item={item} />,
      preview: skillsPreviewOf,
      chips: skillsChipsFor,
    });

    const panel: PanelSurface<SkillsPanelApi> = {
      target: "skills",
      keybinding: "composer.skills",
      open: { type: "openPick", target: "skills" },

      choose: "name",
      deletes: "drop",
      use: (ctx) => useSkillsPanel(store, ctx),

      panel: (state, data) => {
        const cursor =
          state.rows[panelIndex(data.mode, state.rows.length)]?.key ?? "";
        const keys = state.keysOf(cursor);
        return bandPanelView(
          {
            ...bandFactsOf(state, "skills"),
            ...(keys.length === 0 ? {} : { keys }),
          },
          data,
          () => ({
            rowsForFit: PANEL_PANE_ROWS,
            previewNode: <SkillPagePane {...state.panePropsOf(cursor)} />,

            ...(keys.length === 0 ? {} : { cursor: state.cursorOf(cursor) }),
          }),
        );
      },
      pick: (row, state) => {
        state.take(row.key);
      },

      deleteRow: toastPress((state, key) => state.drop(key)),
    };
    app.composer.panel(panel);

    app.composer.command({
      name: "skills",
      description: "Browse and prune the skills this build carries",
      icon: SKILLS_ICON,
      target: "skills",
    });

    app.extensions.register(skillsExtension(store));
  },
);
