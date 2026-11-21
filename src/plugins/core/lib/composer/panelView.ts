import type { Shortcut } from "adwaita-gpuix/shortcuts";
import { panelListWidthOf } from "./panelColumns";
import { panelIndex, type ComposerTarget } from "./mode";
import { panelHints } from "./shortcuts";
import type { ComposerPanelData } from "./panelData";
import type { PanelView } from "../plugin/manifest";
import type {
  ComposerPanelRow,
  ComposerPreviewSpec,
} from "../../components/composer/Composer";

export interface ListPanelFacts {
  target: ComposerTarget;

  rows: readonly ComposerPanelRow[];

  total?: number;

  statusText: string;

  emptyText: string;

  error?: string | null;

  keys?: readonly Shortcut[];

  previewOf(key: string): ComposerPreviewSpec | undefined;
}

export function listPanelView(
  facts: ListPanelFacts,

  data: Pick<ComposerPanelData, "mode">,
  extra?: PanelView | ((cursor: string) => PanelView),
): PanelView {
  const rows = [...facts.rows];
  const active = rows[panelIndex(data.mode, rows.length)];

  const preview =
    active === undefined ? undefined : facts.previewOf(active.key);
  const rest = typeof extra === "function" ? extra(active?.key ?? "") : extra;

  return {
    ...rest,
    rows,
    ...(facts.total === undefined ? {} : { total: facts.total }),
    status: {
      message: facts.statusText,
      hints: panelHints(facts.target, facts.keys),
    },
    ...(facts.error === undefined || facts.error === null || facts.error === ""
      ? {}
      : { error: facts.error }),
    emptyText: facts.emptyText,
    ...(preview === undefined ? {} : { preview }),
  };
}

export interface BandPanelFacts extends ListPanelFacts {
  band?: number;
}

export type BandListState = Omit<ListPanelFacts, "target" | "previewOf"> &
  Partial<Pick<ListPanelFacts, "previewOf">>;

export const bandFactsOf = (
  state: BandListState,
  target: ComposerTarget,
): BandPanelFacts => ({
  ...state,
  target,
  previewOf: state.previewOf ?? (() => undefined),
});

export function bandPanelView(
  facts: BandPanelFacts,
  data: Pick<ComposerPanelData, "mode" | "theme">,
  extra?: PanelView | ((cursor: string) => PanelView),
): PanelView {
  const { band, ...list } = facts;

  return listPanelView(list, data, (cursor) => ({
    listWidth: panelListWidthOf(data.theme, facts.rows, { band }),
    ...(typeof extra === "function" ? extra(cursor) : extra),
  }));
}
