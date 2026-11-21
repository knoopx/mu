import type { AdwaitaTheme } from "adwaita-gpuix";
import type { Shortcut } from "adwaita-gpuix/shortcuts";
import type {
  ComposerPanelRow,
  ComposerPanelSpec,
  ComposerPanelStatusSpec,
} from "./Composer";
import { composerFieldExtraHeight } from "../../lib/composer/fieldRows";
import {
  composerPanelFitHeight,
  composerPanelFitRows,
  composerPanelHeight,
  composerPanelRowsForHeight as panelRowsFor,
  panelChromeHeight,
  previewAskHeight,
  previewRoomOf,
  type PanelSlots,
} from "../../lib/composer/panelHeight";
import {
  panelCanDelete,
  panelCanEdit,
  panelCanOpen,
  panelHints,
} from "../../lib/composer/shortcuts";
import {
  commandRows,
  panelPlaceholder,
  panelStatusText,
} from "../../lib/composer/options";
import {
  panelIndex,
  windowRows,
  type ComposerMode,
  type ComposerTarget,
} from "../../lib/composer/mode";
import type { ComposerPanelData } from "../../lib/composer/panelData";
import { host } from "../../../registry";
import { composeSurfaceOf, panelViewOf } from "../../lib/plugin/surfaces";
import type { PanelView } from "../../lib/plugin/manifest";
import { ROW_HEIGHT } from "../../lib/ui/tokens";
import { composerPanelRowHeight } from "./rows";

const asked = new WeakMap<ComposerPanelData, PanelView | null>();

function viewOf(data: ComposerPanelData): PanelView | null {
  if (asked.has(data)) return asked.get(data) ?? null;
  let view: PanelView | null = null;
  if (data.mode.kind === "commands") view = commandsView(data);
  else if (data.mode.kind === "pick" || data.mode.kind === "compose")
    view = panelViewOf(
      host(),
      data.mode.target,
      data.panelState.get(data.mode.target),
      data,
    );
  asked.set(data, view);
  return view;
}

export function composerPanelRows(data: ComposerPanelData): ComposerPanelRow[] {
  return [...(viewOf(data)?.rows ?? [])];
}

type ListSource = ComposerTarget | "commands";

const listSourceOf = (mode: ComposerMode): ListSource =>
  mode.kind === "pick" ? mode.target : "commands";

const commandsView = (data: ComposerPanelData): PanelView => ({
  rows: commandRows(data.commands, data.query),
  total: data.commands.length,
});

interface ListFit {
  listHeight: number;
  windowedHeight: number;
  maxVisible: number;
}

function listFit(
  t: AdwaitaTheme,
  view: PanelView,
  rows: readonly ComposerPanelRow[],
  mode: ComposerMode,
  panelBand: number,
  slots: PanelSlots,
): ListFit {
  const rowsHeightOf = (list: readonly ComposerPanelRow[]): number =>
    list.reduce((sum, row) => sum + composerPanelRowHeight(t, row), 0);

  const extraLine =
    view.busy === true || view.error !== undefined || rows.length === 0
      ? ROW_HEIGHT
      : 0;
  const maxVisible = composerPanelFitRows(
    t,
    rows,
    panelBand - panelChromeHeight(t, slots),
  );
  return {
    listHeight: rowsHeightOf(rows) + extraLine,
    windowedHeight:
      rowsHeightOf(
        windowRows(rows, panelIndex(mode, rows.length), maxVisible).visible,
      ) + extraLine,
    maxVisible,
  };
}

const listStatus = (
  source: ListSource,
  view: PanelView,
  rowCount: number,
  query: string,
  own?: readonly Shortcut[],
): ComposerPanelStatusSpec =>
  view.status ?? {
    message:
      rowCount === 0
        ? undefined
        : panelStatusText(source, rowCount, view.total, query),
    hints: panelHints(source, own),
  };

const listHandlers = (source: ListSource, data: ComposerPanelData) => ({
  ...(panelCanDelete(source) ? { onDelete: data.onDelete } : {}),
  ...(panelCanOpen(source) ? { onOpen: data.onOpen } : {}),
  ...(panelCanEdit(source) ? { onEdit: data.onEdit } : {}),
});

function listPanelSpec(
  data: ComposerPanelData,
  view: PanelView,
  rows: ComposerPanelRow[],
): ComposerPanelSpec {
  const { theme: t, mode, query, windowHeight } = data;
  const source = listSourceOf(mode);
  const slots: PanelSlots = {
    statusBar: true,
    fieldExtra: view.tall === true ? composerFieldExtraHeight(t, query) : 0,
  };
  const fit = listFit(
    t,
    view,
    rows,
    mode,
    composerPanelHeight(windowHeight),
    slots,
  );

  const paneAsk =
    view.preview === undefined
      ? 0
      : previewAskHeight(t, view.preview.minLines ?? 0);

  const ownAsk =
    view.previewNode === undefined || view.rowsForFit === undefined
      ? 0
      : Math.max(1, view.rowsForFit) * ROW_HEIGHT;
  const listHeight = Math.max(
    view.tall === true ? fit.windowedHeight : fit.listHeight,
    paneAsk,
    ownAsk,
  );
  const height = composerPanelFitHeight(t, windowHeight, listHeight, slots);

  return {
    placeholder: view.placeholder ?? panelPlaceholder(source),
    rows,
    preview: view.preview,
    previewNode: view.previewNode,
    cursor: view.cursor,
    listWidth: view.listWidth,
    height,
    previewRoom: previewRoomOf(t, height, slots),
    maxVisible: fit.maxVisible,
    busy: view.busy === true,
    busyText: view.busyText,
    error: view.error,
    status: listStatus(source, view, rows.length, query, view.keys),
    ...(view.onKey === undefined ? {} : { onKey: view.onKey }),
    ...listHandlers(source, data),
    emptyText: view.emptyText ?? "No matches",
    onPick: data.onPick,
  };
}

// The draft composer is the composer itself: one line, one status row under it,
// and no list beside either.
const COMPOSE_SLOTS: PanelSlots = { field: true, statusBar: true };

function composePanelSpec(
  data: ComposerPanelData,
  view: PanelView | null,
  target: ComposerTarget,
): ComposerPanelSpec {
  const { theme: t, windowHeight } = data;
  const compose = composeSurfaceOf(host(), target);
  const message = view?.status?.message ?? compose?.status;
  const hints = view?.keys ?? view?.status?.hints ?? compose?.keys;

  return {
    placeholder: view?.placeholder ?? compose?.placeholder ?? "Type a line",
    rows: [],
    height: composerPanelFitHeight(t, windowHeight, 0, COMPOSE_SLOTS),
    maxVisible: 0,
    status: {
      ...(message === undefined ? {} : { message }),
      ...(hints === undefined ? {} : { hints: [...hints] }),
    },
    ...(view?.onKey === undefined ? {} : { onKey: view.onKey }),
    onPick: () => {},
  };
}

const BAND_SLOTS: PanelSlots = { field: false, statusBar: true };

function bandPanelSpec(
  data: ComposerPanelData,
  view: PanelView,
): ComposerPanelSpec {
  const { theme: t, windowHeight } = data;
  const band = composerPanelHeight(windowHeight);
  const height =
    view.rowsForFit === undefined
      ? band
      : composerPanelFitHeight(
          t,
          windowHeight,
          Math.max(1, view.rowsForFit) * ROW_HEIGHT,
          BAND_SLOTS,
        );
  return {
    status: view.status,
    rows: [],
    height,
    maxVisible: panelRowsFor(t, band, BAND_SLOTS),
    wide: {
      node: view.node,
      ...(view.onKey === undefined ? {} : { onKey: view.onKey }),
      height,
    },
    onPick: () => {},
  };
}

export function composerPanelSpec(
  data: ComposerPanelData,
  rows: ComposerPanelRow[],
): ComposerPanelSpec | undefined {
  if (data.mode.kind === "draft") return undefined;
  const view = viewOf(data);

  if (data.mode.kind === "compose")
    return composePanelSpec(data, view, data.mode.target);
  if (view === null) return undefined;
  if (view.node !== undefined) return bandPanelSpec(data, view);
  return listPanelSpec(data, view, rows);
}
