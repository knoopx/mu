import { definePlugin, type PanelSurface } from "./lib/plugin/manifest";
import { usePluginPanel, type PluginPanelApi } from "./hooks/usePluginPanel";
import { SessionTreePanel } from "./components/SessionTreePanel";
import { panelIndex } from "./lib/composer/mode";
import { PANEL_FIT_MIN_ROWS } from "./lib/composer/panelHeight";
import {
  panelHints,
  pathCompletionHints,
  userMessageHistoryHints,
} from "./lib/composer/shortcuts";
import {
  userMessageHistoryRows,
  userMessageHistoryStatusText,
} from "./lib/composer/userMessageHistory";
import {
  completionPathOf,
  directorySummary,
  pathCompletionRows,
  pathStatusText,
} from "./lib/composer/pathCompletion";
import { listPanelView } from "./lib/composer/panelView";
import { useFilePanel, type FilePanelApi } from "./hooks/useFilePanel";
import {
  FILE_FILTER_CHOOSE,
  FILE_FILTER_TARGET,
  fileFilterEmptyText,
  fileFilterPanelRows,
  fileListPaneServicesOf,
  fileFilterStatusText,
  type FileListPaneServices,
} from "./lib/files/filterPanel";
import { sessionRows, sessionStatusText } from "./lib/session/sessionRows";
import {
  pluginPanelRows,
  pluginStatusText,
  pluginsEmptyText,
} from "./lib/plugin/panelRows";
import { TREE_HINTS } from "./lib/session/shortcuts";
import {
  CodemodeToolRows,
  isCodemodeTool,
} from "./components/CodemodeToolRows";
import { bannerHeaderBlock } from "./components/BannerBlocks";
import { codemodePreviewOf } from "./lib/codemode/script";
import { checksExtension } from "./lib/checks/hook";
import { checkSwitches } from "./lib/checks/switches";
import { listingRule } from "./lenses/listed";
import { listingLens } from "./lenses/listing";
import { patchRule } from "./lenses/patched";
import { pathsLens } from "./lenses/paths";
import { pictureRule } from "./lenses/picture";
import { searchRule } from "./lenses/searched";
import { searchLens } from "./lenses/search";
import { sliceRule } from "./lenses/slice";
import { sourceLens } from "./lenses/source";
import { lensOf } from "./lib/testing/providers";
import { writtenRule } from "./lenses/written";

export const corePlugin = definePlugin(
  "core",
  {
    title: "Built-in",
    summary: "Draws the log, the composer and every picker the app has.",
    icon: "dashboard",
    category: "core",
  },
  (app) => {
    app.banner.register(bannerHeaderBlock);

    app.extensions.register(checksExtension(() => app.checks.sources()));

    app.lenses.rules(
      pictureRule,
      patchRule,
      writtenRule,
      sliceRule,
      searchRule,
      listingRule,
    );

    app.lenses.register(
      searchLens,
      listingLens,
      pathsLens,
      sourceLens,
      lensOf(() => app.testing.providers()),
    );

    app.log.rows({
      key: "codemode",
      owns: isCodemodeTool,

      frame: "page",
      body: (item) => (
        <CodemodeToolRows item={item} answers={app.log.answers()} />
      ),
      preview: codemodePreviewOf,
    });

    app.composer.panel({
      target: "model",
      keybinding: "composer.models",
      open: { type: "openPick", target: "model" },
      choose: "use",
      panel: (_state, data) => ({
        rows: data.session?.modelRows(data.query) ?? [],
        total: data.session?.modelCount(),
      }),
    });
    app.composer.panel({
      target: "thinking",
      keybinding: "composer.thinking",
      open: { type: "openPick", target: "thinking" },
      choose: "set",
      panel: (_state, data) => ({
        rows: data.session?.thinkingRows(data.query) ?? [],
        total: data.session?.thinkingCount(),
      }),
    });
    app.composer.panel({
      target: "session",
      keybinding: "composer.sessions",
      open: { type: "openPick", target: "session" },
      choose: "resume",
      deletes: "delete",
      panel: (_state, data) => {
        const rows = sessionRows(data.sessionRows, data.query);
        return {
          rows,
          tall: true,
          busy: data.sessionsLoading,
          busyText: "Reading sessions…",
          error: data.sessionsError ?? undefined,
          emptyText: "No sessions for this folder",
          status: {
            message: sessionStatusText(
              data.sessionRows.length,
              data.query,
              rows.length,
            ),
            hints: panelHints("session"),
          },
        };
      },
    });

    const filePanel: PanelSurface<FilePanelApi, FileListPaneServices> = {
      target: "file",
      keybinding: "composer.files",
      open: { type: "openPick", target: "file" },
      choose: "insert",
      deletes: "delete file",
      opens: "open",
      edits: "edit",
      use: (ctx) =>
        useFilePanel({
          cwd: ctx.cwd,

          open: ctx.workedOn,
          query: ctx.query,
          descend: ctx.actions.descend,
        }),
      panel: (state, data) =>
        listPanelView(
          {
            target: "file",
            rows: state.rows,
            total: state.total,
            statusText: state.statusText,
            emptyText: state.emptyText,
            keys: state.keys,
            previewOf: (key) => data.previewFor(key),
          },
          data,

          { onKey: (event) => state.runKey(event) },
        ),

      paneServices: fileListPaneServicesOf,
    };
    app.composer.panel(filePanel);

    const fileFilterPanel: PanelSurface<null, FileListPaneServices> = {
      target: FILE_FILTER_TARGET,
      from: "file",
      open: { type: "descend", target: FILE_FILTER_TARGET },
      choose: FILE_FILTER_CHOOSE,
      panel: (_state, data, files) => {
        const rows = fileFilterPanelRows(
          files.counts,
          files.folderTotal,
          files.filter,
          data.query,
        );
        return listPanelView(
          {
            target: FILE_FILTER_TARGET,
            rows,
            statusText: fileFilterStatusText(
              files.counts.length + 1,
              files.folderTotal,
            ),
            emptyText: fileFilterEmptyText,
            previewOf: () => undefined,
          },
          data,
        );
      },
      pick: (row, _state, actions) => {
        actions.paneServices?.apply(row.key);

        actions.close();
      },
    };
    app.composer.panel(fileFilterPanel);

    app.composer.panel({
      target: "path",
      open: { type: "openPick", target: "path" },
      choose: "use",
      panel: (_state, data) => {
        const rows = pathCompletionRows(data.query, data.cwd);
        const active = rows[panelIndex(data.mode, rows.length)];
        let preview = {};
        if (active !== undefined && active.kind === "option") {
          const spec = data.previewFor(completionPathOf(active.key, data.cwd));
          const note = directorySummary(active.key, data.cwd);
          preview = { preview: note === undefined ? spec : { ...spec, note } };
        }
        return {
          rows,
          tall: true,
          emptyText: "No path matches",
          status: {
            message: pathStatusText(data.query, rows.length),
            hints: pathCompletionHints(),
          },
          ...preview,
        };
      },
    });
    app.composer.panel({
      target: "userMessageHistory",
      keybinding: "composer.userMessageHistory",
      open: { type: "openPick", target: "userMessageHistory" },
      choose: "use",
      panel: (_state, data) => {
        const rows = userMessageHistoryRows(data.userMessages, data.query);
        return {
          rows,
          tall: true,
          busy: data.userMessagesLoading && rows.length === 0,
          busyText: "Reading user messages of all sessions…",
          error: data.userMessagesError ?? undefined,
          emptyText: "No user messages in this folder’s sessions",
          status: {
            message: userMessageHistoryStatusText(
              data.userMessages.length,
              data.query,
              rows.length,
            ),
            hints: userMessageHistoryHints(),
          },
        };
      },
    });

    app.composer.panel({
      target: "tree",
      keybinding: "composer.tree",
      open: { type: "openPick", target: "tree" },
      wide: true,
      choose: "jump",
      panel: (_state, data) => ({
        node: (
          <SessionTreePanel
            model={data.tree}
            sel={data.tree.sel}
            listRef={data.tree.listRef}
            onSelect={data.tree.select}
          />
        ),
        status: {
          message: `${data.tree.rows.length} of ${data.tree.total} points · ${data.tree.filterLabel}`,
          hints: TREE_HINTS,
        },
        onKey: (event) => data.tree.onKey(event),
        rowsForFit: Math.max(PANEL_FIT_MIN_ROWS, data.tree.rows.length),
      }),
    });
    app.composer.panel({
      target: "theme",
      keybinding: "composer.theme",
      open: { type: "openPick", target: "theme" },
      choose: "apply",
      panel: (_state, data) => ({
        rows: data.themePanel.rows,
        total: data.themePanel.total,
      }),
    });
    app.composer.panel({
      target: "accent",
      keybinding: "composer.accent",
      open: { type: "openPick", target: "accent" },
      choose: "apply",
      panel: (_state, data) => ({
        rows: data.themePanel.rows,
        total: data.themePanel.total,
      }),
    });

    const pluginsPanel: PanelSurface<PluginPanelApi> = {
      target: "plugins",
      keybinding: "composer.plugins",
      open: { type: "openPick", target: "plugins" },
      choose: "switch",
      use: (ctx) => usePluginPanel(ctx),

      panel: (state, data) => {
        const rows = pluginPanelRows(data.query, {
          theme: data.theme,
          width: state.band,
        });
        return {
          rows,
          status: {
            message: pluginStatusText(data.query, rows.length),
            hints: panelHints("plugins"),
          },
          emptyText: pluginsEmptyText(data.query),
        };
      },

      pick: (row, state, actions) => {
        actions.toast(state.toggle(row.key));
      },
    };
    app.composer.panel(pluginsPanel);

    app.composer.command({
      name: "model",
      description: "Load a model by name",
      icon: "layers",
      target: "model",
    });
    app.composer.command({
      name: "thinking",
      description: "How long the model thinks first",
      icon: "autoAwesome",
      target: "thinking",
    });
    app.composer.command({
      name: "compact",
      description: "Compact the session context",
      icon: "inbox",
    });
    app.composer.command({
      name: "new",
      description: "Start a new chat",
      icon: "add",

      keybinding: "ui.newSession",
    });
    app.composer.command({
      name: "resume",
      description: "Resume an existing session",
      icon: "schedule",
      target: "session",
    });
    app.composer.command({
      name: "theme",
      description: "Switch the theme with a live preview",
      icon: "darkMode",
      target: "theme",
    });
    app.composer.command({
      name: "accent",
      description: "Switch the accent colour with a live preview",
      icon: "palette",
      target: "accent",
    });
    app.composer.command({
      name: "tree",
      description: "Jump back to an earlier point in this session",
      icon: "accountTree",
      target: "tree",
    });
    app.composer.command({
      name: "plugins",
      description: "List what this build is made of, and switch a plugin off",
      icon: "extension",
      target: "plugins",
    });
    app.composer.command({
      name: "auto-format",
      description: "Switch formatting the files mu writes after each write",
      icon: "textFormat",

      act: (toast) => toast(checkSwitches.toggleFormat()),
    });
    app.composer.command({
      name: "auto-lint",
      description: "Switch checking the files mu writes after each write",
      icon: "spellcheck",

      act: (toast) => toast(checkSwitches.toggleLint()),
    });
  },
);
