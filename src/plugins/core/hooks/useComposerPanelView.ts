import { useMemo, useRef } from "react";
import type { AdwaitaTheme } from "adwaita-gpuix";

import { host } from "../../registry";
import { commandSurfaces } from "../lib/plugin/surfaces";
import {
  composerPanelRows,
  composerPanelSpec,
} from "../components/composer/panels";
import {
  panelIndex,
  panelTarget,
  type ComposerMode,
} from "../lib/composer/mode";
import type { ComposerPanelData } from "../lib/composer/panelData";
import type { CommandSurface } from "../lib/plugin/manifest";
import type {
  ComposerPanelRow,
  ComposerPanelSpec,
} from "../components/composer/Composer";
import type { ChatSession } from "../lib/session/chatSession";
import type { SessionListRow } from "../lib/session/sessionList";
import type { PickIntent } from "../lib/composer/mode";
import type { ChatPanels } from "./useChatPanels";

export interface ComposerPanelView {
  rows: ComposerPanelRow[];

  panel: ComposerPanelSpec | undefined;

  activeSessionRow: SessionListRow | undefined;
}

export interface ComposerPanelViewOptions {
  panels: ChatPanels;

  theme: AdwaitaTheme;

  cwd: string;

  mode: ComposerMode;

  session: ChatSession | null;
}

function sessionRowUnderCursor(
  rows: readonly SessionListRow[],
  panelRows: readonly ComposerPanelRow[],
  mode: ComposerMode,
): SessionListRow | undefined {
  const row = panelRows[panelIndex(mode, panelRows.length)];
  if (row === undefined) return undefined;
  return rows.find((item) => item.path === row.key);
}

function panelViewOf(data: ComposerPanelData): ComposerPanelView {
  const rows = composerPanelRows(data);
  const underCursor =
    panelTarget(data.mode) === "session"
      ? sessionRowUnderCursor(data.sessionRows, rows, data.mode)
      : undefined;
  return {
    rows,
    panel: composerPanelSpec(data, rows),
    activeSessionRow: underCursor,
  };
}

/**
 * The band the composer stands in: its rows, the height and widths it asked for,
 * and the session row under its cursor.
 *
 * Building it walks the panel's rows once per figure column, twice for the height
 * it fits and once more for the width of its list, and it asks the plugin that
 * owns the band for the rows themselves. None of that belongs to a paint of the
 * log: a streaming answer repaints the window many times a second and changes
 * nothing the band is built from, so the band keeps what it already had.
 */
export function useComposerPanelView(
  options: ComposerPanelViewOptions,
): ComposerPanelView {
  const { panels, theme, cwd, mode, session } = options;
  const {
    query,
    sessions,
    userMessages,
    themePanel,
    path,
    tree,
    panelState,
    previewFor,
    windowHeight,
  } = panels;

  const commands = useMemo(() => commandSurfaces(host()), []);

  // The band's handlers are called, never compared, so they ride a reference:
  // then a paint that moved no row can take back the band that was built from the
  // rows it still has.
  const standing = useRef({ panels, mode });
  standing.current = { panels, mode };
  const handlers = useMemo(
    () => ({
      onPick: (row: ComposerPanelRow, intent: PickIntent): void =>
        standing.current.panels.composerActions.pickRow(
          row,
          intent,
          standing.current.panels.panelState,
        ),
      onDelete: (row: ComposerPanelRow): void =>
        standing.current.panels.composerActions.deleteRow(
          row,
          standing.current.panels.panelState,
        ),
      onOpen: (row: ComposerPanelRow): void =>
        standing.current.panels.composerActions.openRow(row),
      onEdit: (row: ComposerPanelRow): void =>
        standing.current.panels.composerActions.editRow(row),
    }),
    [],
  );

  return useMemo(() => {
    const data: ComposerPanelData = {
      cwd,
      theme,
      mode,
      query,

      commands,
      session,
      themePanel,
      path,
      sessionRows: sessions.rows,
      sessionsLoading: sessions.loading,
      sessionsError: sessions.error,
      userMessages: userMessages.messages,
      userMessagesLoading: userMessages.loading,
      userMessagesError: userMessages.error,
      tree,

      panelState,
      previewFor,
      windowHeight,

      onPick: handlers.onPick,
      onDelete: handlers.onDelete,
      onOpen: handlers.onOpen,
      onEdit: handlers.onEdit,
    };
    return panelViewOf(data);
  }, [
    cwd,
    theme,
    mode,
    query,
    commands,
    session,
    themePanel,
    path,
    sessions,
    userMessages,
    tree,
    panelState,
    previewFor,
    windowHeight,
    handlers,
  ]);
}
