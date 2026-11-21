export const NEWS_FEED_ROOT = "https://news.google.com/rss/search";

export const NEWS_HEADERS: Readonly<Record<string, string>> = {
  accept: "application/rss+xml, application/xml, text/xml, */*",
};

export const NEWS_CACHE_NAMESPACE = "mu-google-news";

export const NEWS_TTL_MS = 15 * 60_000;

export const REQUEST_TIMEOUT_MS = 20_000;

export const DEFAULT_NEWS_LIMIT = 10;
export const MAX_NEWS_LIMIT = 50;

export const DEFAULT_NEWS_WINDOW = "1d";

export const NEWS_WINDOW_PATTERN = /^\d{1,3}[dw]$/;

export const NEWS_EMPTY =
  "nothing was written about that in the window asked for";
