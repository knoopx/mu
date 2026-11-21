import { GOOGLE_NEWS_SEARCH_TOOL } from "../constants";
import { headlinesText } from "../lib/googleNews/text";
import type { Headline, NewsSearchDetails } from "../types";
import {
  toolCallFixture,
  type ToolFixture,
} from "../../../../test/fixtures/tool";

const ago = (minutes: number): string =>
  new Date(Date.now() - minutes * 60_000).toISOString();

const ARTICLE = (
  title: string,
  outlet: string,
  host: string,
  minutes: number,
): Headline => ({
  rank: 0,
  title: `${title} - ${outlet}`,
  source: outlet,
  host,
  url: `https://news.google.com/rss/articles/${title.toLowerCase().replace(/\W+/g, "-")}`,
  published: minutes < 0 ? "" : ago(minutes),
});

export const APPLE_HEADLINES: Headline[] = [
  ARTICLE(
    "Apple's iPhone shipments rise for a second quarter",
    "Reuters",
    "reuters.com",
    42,
  ),
  ARTICLE(
    "The Mac mini is the cheapest way into Apple's AI stack",
    "The Verge",
    "theverge.com",
    190,
  ),
  ARTICLE(
    "Apple closes its 28-year-old support forum in November",
    "TechCrunch",
    "techcrunch.com",
    1_450,
  ),
  ARTICLE(
    "An undated item the feed left without a date",
    "Bloomberg",
    "bloomberg.com",
    -1,
  ),
].map((row, at) => ({ ...row, rank: at + 1 }));

export const APPLE_NEWS_DETAILS: NewsSearchDetails = {
  status: "ok",
  query: "apple",
  window: "1d",
  headlines: APPLE_HEADLINES,
  count: APPLE_HEADLINES.length,
  notShown: 95,
  error: "",
  elapsedMs: 214,
  cached: false,
};

export const QUIET_NEWS_DETAILS: NewsSearchDetails = {
  status: "no-results",
  query: "a company nobody wrote about",
  window: "7d",
  headlines: [],
  count: 0,
  notShown: 0,
  error: "",
  elapsedMs: 188,
  cached: false,
};

export const NEWS_ITEM: ToolFixture = toolCallFixture(
  "call-news",
  GOOGLE_NEWS_SEARCH_TOOL,
  { query: "apple", when: "1d" },
  "ok",
  headlinesText("apple", "1d", APPLE_HEADLINES),
  { details: APPLE_NEWS_DETAILS },
);

export const QUIET_NEWS_ITEM: ToolFixture = toolCallFixture(
  "call-news-quiet",
  GOOGLE_NEWS_SEARCH_TOOL,
  { query: "a company nobody wrote about", when: "7d" },
  "ok",
  headlinesText("a company nobody wrote about", "7d", []),
  { details: QUIET_NEWS_DETAILS },
);
