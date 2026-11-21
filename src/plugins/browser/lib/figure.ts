import type { BrowserAction, BrowserFigure, BrowserStatus } from "../types";

const BLANK: Omit<BrowserFigure, "action" | "status"> = {
  browser: "",
  tabs: [],
  pages: [],
  bookmarks: [],
  history: [],
  total: 0,
  omitted: 0,
  opened: 0,
  closed: 0,
  window: "",
  tab: "",
  url: "",
  expression: "",
  value: "",
  path: "",
  bytes: 0,
  query: "",
  limit: 0,
  profile: "",
  database: "",
  error: "",
  elapsedMs: 0,
};

export type FigureSeed = Partial<Omit<BrowserFigure, "action" | "status">> & {
  action: BrowserAction;
  status: BrowserStatus;
  startedAt?: number;
};

export function figureOf(seed: FigureSeed): BrowserFigure {
  const { startedAt, ...rest } = seed;
  return {
    ...BLANK,
    ...rest,
    elapsedMs:
      startedAt === undefined ? 0 : Math.max(0, Date.now() - startedAt),
  };
}
