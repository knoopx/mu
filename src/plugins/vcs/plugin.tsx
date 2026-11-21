import { definePlugin, type PanelSurface } from "../core/lib/plugin/manifest";
import { VCS_IDENTITY } from "./identity";
import { changeLens } from "./lenses/change";
import { commitLens } from "./lenses/commit";
import { commitsLens } from "./lenses/commits";
import { patchLens } from "./lenses/patch";
import { statLens } from "./lenses/stat";
import { listPanelView } from "../core/lib/composer/panelView";
import { ChangesPanel } from "./components/ChangesPanel";
import {
  BOOKMARK_CHOOSE,
  BOOKMARK_DELETE,
  BOOKMARK_EMPTY_TEXT,
  BOOKMARK_TARGET,
  bookmarkPanelRows,
  bookmarkStatusText,
} from "./lib/bookmarkPanel";
import {
  REVSET_CHOOSE,
  REVSET_EMPTY_TEXT,
  REVSET_TARGET,
  revsetPanelRows,
  revsetStatusText,
} from "./lib/revsetPanel";
import {
  useBookmarkPanel,
  type BookmarkPanelApi,
} from "./hooks/useBookmarkPanel";
import {
  changeStackPaneServicesOf,
  type ChangeStackPaneServices,
} from "./lib/paneServices";
import {
  JUJUTSU_SKILL,
  JUJUTSU_SKILL_DESCRIPTION,
  JUJUTSU_SKILL_NAME,
} from "./lib/skill";
import { OplogPanel } from "./components/OplogPanel";
import { changesStatus, oplogStatus } from "./lib/panelStatus";
import {
  useChangesPanel,
  type ChangesPanelState,
} from "./hooks/useChangesPanel";
import { useOplogPanel, type OplogPanelState } from "./hooks/useOplogPanel";
import { vcsConflictsCommand } from "./tools/vcsConflicts";
import { vcsNewCommand } from "./tools/vcsNew";
import { vcsDescribeCommand } from "./tools/vcsDescribe";
import { vcsFileDiffCommand } from "./tools/vcsFileDiff";
import { vcsFileHistoryShowCommand } from "./tools/vcsFileHistoryShow";
import { vcsFileHistoryCommand } from "./tools/vcsFileHistory";
import { vcsFileSplitCommand } from "./tools/vcsFileSplit";
import { vcsHunkListCommand } from "./tools/vcsHunkList";
import { vcsHunkSplitCommand } from "./tools/vcsHunkSplit";
import { vcsLogCommand } from "./tools/vcsLog";
import { vcsOplogCommand } from "./tools/vcsOplog";
import { vcsSquashCommand } from "./tools/vcsSquash";
import {
  isVcsCommand,
  vcsChipsOf,
  vcsToolPreviewOf,
  VcsToolRows,
} from "./components/VcsToolRows";
import {
  bannerActivityBlock,
  bannerChangesBlock,
} from "./components/BannerBlocks";

export const vcsPlugin = definePlugin("vcs", VCS_IDENTITY, (app) => {
  app.lenses.register(patchLens, changeLens, statLens, commitsLens, commitLens);

  app.commands.register(
    vcsLogCommand,
    vcsFileDiffCommand,
    vcsFileHistoryCommand,
    vcsFileHistoryShowCommand,
    vcsConflictsCommand,
    vcsOplogCommand,
    vcsDescribeCommand,
    vcsNewCommand,
    vcsSquashCommand,
    vcsFileSplitCommand,
    vcsHunkListCommand,
    vcsHunkSplitCommand,
  );

  app.memory.register({
    name: JUJUTSU_SKILL_NAME,
    description: JUJUTSU_SKILL_DESCRIPTION,
    body: JUJUTSU_SKILL,
  });

  app.banner.register(bannerActivityBlock, bannerChangesBlock);

  app.log.rows({
    key: "vcs",
    owns: isVcsCommand,
    body: (item) => <VcsToolRows item={item} />,
    preview: vcsToolPreviewOf,
    chips: vcsChipsOf,
  });

  const changes: PanelSurface<ChangesPanelState, ChangeStackPaneServices> = {
    target: "changes",
    keybinding: "composer.changes",
    open: { type: "openChanges" },
    wide: true,
    choose: "open",
    use: (ctx) =>
      useChangesPanel({
        cwd: ctx.cwd,
        toast: ctx.toast,

        enabled: ctx.workedOn,
        onPickText: ctx.actions.pickText,
        onInstruction: ctx.actions.sendInstruction,
        descend: ctx.actions.descend,
      }),
    panel: (state) => ({
      node: <ChangesPanel panel={state} />,
      status: changesStatus(state),
      onKey: (event) => state.onKey(event),
    }),

    paneServices: changeStackPaneServicesOf,
  };
  app.composer.panel(changes);

  const revsets: PanelSurface<null, ChangeStackPaneServices> = {
    target: REVSET_TARGET,
    from: changes.target,
    open: { type: "descend", target: REVSET_TARGET },
    choose: REVSET_CHOOSE,
    panel: (_state, data, stack) => {
      const rows = revsetPanelRows(data.query, stack.revset.revset);
      return listPanelView(
        {
          target: REVSET_TARGET,
          rows,
          statusText: revsetStatusText(rows.length, stack.revset.label),
          emptyText: REVSET_EMPTY_TEXT,
          previewOf: () => undefined,
        },
        data,
      );
    },
    pick: (row, _state, actions) => {
      actions.paneServices?.pointAt({
        label: row.kind === "option" ? row.label : row.key,
        revset: row.key,
      });

      actions.close();
    },
  };
  app.composer.panel(revsets);

  const bookmarks: PanelSurface<BookmarkPanelApi, ChangeStackPaneServices> = {
    target: BOOKMARK_TARGET,
    from: changes.target,
    open: { type: "descend", target: BOOKMARK_TARGET },
    choose: BOOKMARK_CHOOSE,
    deletes: BOOKMARK_DELETE,
    use: (ctx) => useBookmarkPanel({ open: ctx.open }),
    panel: (state, data, stack) =>
      listPanelView(
        {
          target: BOOKMARK_TARGET,
          rows: bookmarkPanelRows(
            state.names,
            data.query,
            stack.change?.bookmarks ?? [],
          ),
          statusText: bookmarkStatusText(
            state.names.length,
            stack.change?.shortId ?? "nothing",
          ),
          emptyText: BOOKMARK_EMPTY_TEXT,
          previewOf: () => undefined,
        },
        data,
        { busy: state.loading, busyText: "Reading bookmarks…" },
      ),
    pick: (row, _state, actions) => {
      void actions.paneServices?.bookmark(row.key);
      actions.close();
    },
    deleteRow: (row, state, actions) => {
      if (!state.names.includes(row.key)) return;
      void actions.paneServices?.forget(row.key);
    },
  };
  app.composer.panel(bookmarks);

  const oplog: PanelSurface<OplogPanelState> = {
    target: "oplog",
    keybinding: "composer.oplog",
    open: { type: "openPick", target: "oplog" },
    wide: true,
    use: (ctx) =>
      useOplogPanel({ cwd: ctx.cwd, toast: ctx.toast, enabled: ctx.open }),
    panel: (state) => ({
      node: <OplogPanel panel={state} />,
      status: oplogStatus(state),
      onKey: (event) => state.onKey(event),
    }),
  };
  app.composer.panel(oplog);

  app.composer.command({
    name: "changes",
    description: "Browse the change stack, files and diffs",
    icon: "list",
    target: "changes",
  });
  app.composer.command({
    name: "oplog",
    description:
      "Browse the repo's operation record and rewind the repo to one",
    icon: "history",
    target: "oplog",
  });
});
