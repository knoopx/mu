import { countLabel } from "../utils/measures";

export interface PageWindow {
  page: number;

  pages: number;

  limit: number;

  total: number;
}

export const pagePhraseOf = (window: PageWindow): string =>
  window.pages <= 1
    ? String(Math.max(1, window.page))
    : `${String(window.page)} of ${String(window.pages)}`;

export const pageChipOf = (window: PageWindow): string =>
  window.pages <= 1 ? "" : pagePhraseOf(window);

export const nextPageOf = (window: PageWindow): string => {
  if (window.pages <= 1 || window.page >= window.pages) return "";
  return `page ${String(window.page)} of ${String(
    window.pages,
  )}: ask page=${String(window.page + 1)} for the next ${String(
    window.limit,
  )} of the ${countLabel(window.total)} that matched`;
};
