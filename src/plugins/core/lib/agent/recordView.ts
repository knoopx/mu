import { blocks, clipText, counted } from "./toolText";
import {
  drawnStatusOf,
  type AnswerStatus,
  type PricedProduct,
} from "./toolDetails";
import { headerLineOf } from "./toolPreview";
import type { ToolPaintRow } from "../ui/toolRowPaint";

interface Reasoned {
  error: string;
}

interface SearchFigure {
  query: string;
  hits: readonly unknown[];
}

export const figureErrorOf = <S extends Reasoned, D extends Reasoned>(
  search: S | null,
  record: D | null,
): string => search?.error ?? record?.error ?? "";

interface Statused {
  status: string;
  error: string;
}

interface Drawn {
  status: AnswerStatus;
}

export const nothingAnswerOf = (
  figure: Statused,
  rows: readonly unknown[],
  emptyNote: string,
  failed: readonly string[] = ["failed"],
): string => {
  if (failed.includes(figure.status))
    return blocks("", figure.error === "" ? emptyNote : figure.error);
  // Not-found is no empty result: the thing itself is not there, and a plain
  // answer says nothing about it — the detail's own refusal speaks.
  if (figure.status === "not-found") return "";
  if (rows.length === 0)
    return blocks("", figure.error === "" ? emptyNote : figure.error);
  return "";
};

export const searchScopeOf = <S extends SearchFigure>(
  search: S,
  unit: string,
  extra: readonly string[] = [],
): string =>
  headerLineOf(search.query, [counted(search.hits.length, unit), ...extra]);

export const askedForSearchOf = (name: string): boolean =>
  name.toLowerCase().includes("search");

export interface AnswerPair<
  S extends Drawn,
  D extends Drawn,
  SK extends string,
  OK extends string,
> {
  status: AnswerStatus;

  kind: SK | OK;

  found: S | D | null;

  search: S | null;

  other: D | null;
}

/**
 * Which arm a tool with a search figure and a single-record figure answered
 * with: the search figure when it is there, the record figure otherwise, and
 * the status the row draws for either. `arms` names those two arms in the words
 * the plugin's own view uses.
 */
export function answerPairOf<
  S extends Drawn,
  D extends Drawn,
  SK extends string,
  OK extends string,
>(
  details: unknown,
  itemStatus: string,
  arms: { search: SK; other: OK },
  figures: {
    search: (details: unknown) => S | null;
    other: (details: unknown) => D | null;
  },
): AnswerPair<S, D, SK, OK> {
  const search = figures.search(details);
  const other = figures.other(details);
  const found = search ?? other;

  return {
    status: drawnStatusOf(itemStatus, found, "failed", "no-results"),
    kind: search === null ? arms.other : arms.search,
    found,
    search,
    other,
  };
}

export function unansweredViewOf<Status, S, D>(
  name: string,
  status: Status,
): {
  status: Status;
  kind: "search" | "detail";
  search: S | null;
  detail: D | null;
} {
  return {
    status,
    kind: askedForSearchOf(name) ? "search" : "detail",
    search: null,
    detail: null,
  };
}

export const hitRowsOf = <T>(
  hits: readonly T[],
  limit: number,
  named: (hit: T) => string,
  cells: (hit: T) => Pick<ToolPaintRow, "secondary" | "badge" | "trailing">,
): ToolPaintRow[] =>
  hits.slice(0, limit).map((hit, at) => {
    const name = named(hit);
    return { key: `${String(at)}-${name}`, primary: name, ...cells(hit) };
  });

// Where a search answer keys its rows by their order, a store keys a product row
// by the store's own id for it, so the same product met twice is one row. Each
// store paints the row's own cells; the key, and the cut at the limit, are one
// rule for every store.
export const hitRowsByIdOf = <H extends { id: string }>(
  hits: readonly H[],
  limit: number,
  paint: (hit: H) => Omit<ToolPaintRow, "key">,
): ToolPaintRow[] =>
  hits.slice(0, limit).map((hit) => ({ key: `hit-${hit.id}`, ...paint(hit) }));

// The columns every store states for a product it priced: the id, the product's
// own words, the brand when the store names one, the price, and what a unit of it
// costs. A store adds the columns only it has, after these.
export const hitColumnsOf = (
  product: PricedProduct,
  nameWidth: number,
  label: (price: number) => string,
): Record<string, string> => ({
  id: product.id,
  product: clipText(product.name, nameWidth),
  ...(product.brand === "" ? {} : { brand: product.brand }),
  price: label(product.price),
  ...(product.unitPrice === "" ? {} : { per_unit: product.unitPrice }),
});

// A store search that came back with rows is never a nothing answer, and the two
// words a store answers with when it has none — it failed, or it found nothing for
// those words — stand in the same order: the store's own error, else its own
// suggestion for plainer words.
export const searchNothingOf = (
  figure: Statused,
  hits: readonly unknown[],
  emptyNote: string,
): string => nothingAnswerOf(figure, hits, emptyNote, ["failed", "not-found"]);
