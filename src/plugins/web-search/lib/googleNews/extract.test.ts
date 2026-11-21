import { describe, expect, test } from "bun:test";

import { feedItemsOf, feedUrl, headlinesOf } from "./extract";

const FEED = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<rss version="2.0" xmlns:media="http://search.yahoo.com/mrss/">
  <channel>
    <generator>NFE/5.0</generator>
    <title>"AAPL when:1d" - Google News</title>
    <lastBuildDate>Sat, 14 Nov 2026 22:23:28 GMT</lastBuildDate>
    <item>
      <title>Institutional Flow in Apple (AAPL) — Moomoo</title>
      <link>https://news.google.com/rss/articles/CBMirw?oc=5</link>
      <guid isPermaLink="false">CBMirw</guid>
      <pubDate>Sat, 14 Nov 2026 15:42:34 GMT</pubDate>
      <source url="https://www.moomoo.com">Moomoo</source>
    </item>
    <item>
      <title>Apple to close its forum - TechCrunch</title>
      <link>https://news.google.com/rss/articles/CBMihw?oc=5</link>
      <pubDate>Fri, 13 Nov 2026 09:00:00 GMT</pubDate>
      <source url="https://techcrunch.com">TechCrunch</source>
    </item>
    <item>
      <title></title>
      <link>https://news.google.com/rss/articles/CBMix</link>
      <source url="https://example.com">Example</source>
    </item>
    <item>
      <title>A headline with no link</title>
      <pubDate>Fri, 13 Nov 2026 09:00:00 GMT</pubDate>
    </item>
    <item>
      <title>Undated but openable</title>
      <link>https://news.google.com/rss/articles/CBMiy</link>
    </item>
  </channel>
</rss>`;

describe("feedItemsOf", () => {
  test("every item is a row, in the feed's order", () => {
    const items = feedItemsOf(FEED);

    expect(items.map((item) => item.source)).toEqual([
      "Moomoo",
      "TechCrunch",
      "",
    ]);
  });

  test("an item the feed left without a title or a link is not a row", () => {
    expect(feedItemsOf(FEED).map((item) => item.title)).toEqual([
      "Institutional Flow in Apple (AAPL) — Moomoo",
      "Apple to close its forum - TechCrunch",
      "Undated but openable",
    ]);
  });

  test("the host is the outlet's own, taken from the item's attribute, not the redirect", () => {
    const [first] = feedItemsOf(FEED);

    expect(first?.host).toBe("moomoo.com");
    expect(first?.url).toContain("news.google.com/rss/articles");
  });

  test("a date is the item's date, and an item without one keeps its blank date", () => {
    const items = feedItemsOf(FEED);

    expect(items[0]?.published).toBe("2026-11-14T15:42:34.000Z");
    expect(items[items.length - 1]?.published).toBe("");
  });

  test("a body that is not a feed is said so rather than answered as an empty list", () => {
    expect(() =>
      feedItemsOf("<html><body>a consent wall</body></html>"),
    ).toThrow("not a feed");
  });
});

describe("feedUrl", () => {
  test("the window travels inside the query, which is the only place it means anything", () => {
    expect(feedUrl("AAPL", "7d")).toContain("q=AAPL%20when%3A7d");
  });

  test("a phrase query is encoded as one query", () => {
    expect(feedUrl("apple watch", "1d")).toContain(
      "q=apple%20watch%20when%3A1d",
    );
  });
});

describe("headlinesOf", () => {
  test("the rank is the feed's order, and the cut is what the limit said", () => {
    const items = feedItemsOf(FEED);
    const rows = headlinesOf(items, 2);

    expect(rows.map((row) => row.rank)).toEqual([1, 2]);
    expect(rows).toHaveLength(2);
  });

  test("asking for less than one row still answers one", () => {
    expect(headlinesOf(feedItemsOf(FEED), 0)).toHaveLength(1);
  });
});
