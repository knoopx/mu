export type BrowserAction =
  | "tabs"
  | "open"
  | "close"
  | "navigate"
  | "text"
  | "html"
  | "eval"
  | "screenshot"
  | "bookmarks"
  | "history";

export type BrowserStatus =
  | "ok"
  | "empty"
  | "no-match"
  | "missing"
  | "timeout"
  | "failed";

export interface TabRecord {
  id: string;
  window: number;
  title: string;
  url: string;
  playing: boolean;
  muted: boolean;
  active: boolean;
}

export interface PageRecord {
  tabId: string;
  title: string;
  url: string;
  chars: number;
  body: string;
  truncated: boolean;
}

export interface BookmarkRecord {
  title: string;
  url: string;
  domain: string;
  added: string;
}

export interface HistoryRecord {
  url: string;
  title: string;
  lastVisited: string;
  visits: number;
}

export interface BrowserFigure {
  action: BrowserAction;
  status: BrowserStatus;

  browser: string;
  tabs: TabRecord[];
  pages: PageRecord[];
  bookmarks: BookmarkRecord[];
  history: HistoryRecord[];

  total: number;
  omitted: number;

  opened: number;
  closed: number;
  window: string;

  tab: string;
  url: string;
  expression: string;
  value: string;

  path: string;
  bytes: number;

  query: string;
  limit: number;
  profile: string;
  database: string;

  error: string;
  elapsedMs: number;
}

export interface CommandOutcome {
  stdout: string;
  stderr: string;
  code: number;
  missing: boolean;
  timedOut: boolean;
}
