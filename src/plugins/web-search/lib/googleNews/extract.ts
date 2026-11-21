import {
  attrsOf,
  elems,
  first,
  parseXml,
  text,
} from "../../../core/lib/net/xml";
import { hostOf } from "../../../../utils/urlText";
import { NEWS_FEED_ROOT } from "./constants";
import type { Headline } from "./types";

export interface FeedItem {
  title: string;
  source: string;

  host: string;
  url: string;
  published: string;
}

const isoOf = (value: string): string => {
  const at = Date.parse(value);
  return Number.isFinite(at) ? new Date(at).toISOString() : "";
};

export const feedUrl = (query: string, window: string): string =>
  `${NEWS_FEED_ROOT}?q=${encodeURIComponent(
    `${query.trim()} when:${window}`,
  )}&hl=en-US&gl=US&ceid=US:en`;

export function feedItemsOf(body: string): FeedItem[] {
  const channel = first(first(parseXml(body), "rss"), "channel");
  if (channel === undefined)
    throw new Error("the feed answered with something that is not a feed");

  return elems(channel, "item")
    .map((item) => {
      const title = text(item, "title");
      const url = text(item, "link");
      if (title === "" || url === "") return null;

      return {
        title,
        source: text(item, "source"),
        host: hostOf(attrsOf(item, "source")["url"] ?? ""),
        url,
        published: isoOf(text(item, "pubDate")),
      };
    })
    .filter((item): item is FeedItem => item !== null);
}

export function headlinesOf(
  items: readonly FeedItem[],
  limit: number,
): Headline[] {
  return items.slice(0, Math.max(1, limit)).map((item, at) => ({
    rank: at + 1,
    title: item.title,
    source: item.source,
    host: item.host,
    url: item.url,
    published: item.published,
  }));
}
