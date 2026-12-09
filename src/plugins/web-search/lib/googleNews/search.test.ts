import { fakeDisk } from "../../../../../test/disk";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { beforeEach, describe, expect, test } from "vitest";

import { searchNews, windowOf } from "./search";
import { DEFAULT_NEWS_WINDOW } from "./constants";
import { headlinesText, metaOf, windowPhrase } from "./text";
import type { FeedLoader } from "./search";

// Set before every test: the run pins the environment back between tests,
// and a module-scope override would land on another file's tests under a
// runner that collects every file before running any.
const cacheDir = fakeDisk.folder("mu-news");
beforeEach(() => {
  process.env["XDG_CACHE_HOME"] = cacheDir;
});

const item = (title: string, at: string, source = "Reuters"): string => `
  <item>
    <title>${title} - ${source}</title>
    <link>https://news.google.com/rss/articles/${title}</link>
    ${at === "" ? "" : `<pubDate>${at}</pubDate>`}
    <source url="https://example.com">${source}</source>
  </item>`;

const feed = (items: readonly string[]): string =>
  `<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel><title>a feed</title>${items.join("")}</channel></rss>`;

const answering =
  (body: string): FeedLoader =>
  async () => ({ code: 200, body, error: "" });

describe("windowOf", () => {
  test("a day or a week is the window the feed reads", () => {
    expect(windowOf(undefined).window).toBe(DEFAULT_NEWS_WINDOW);
    expect(windowOf("7d").window).toBe("7d");
    expect(windowOf("30D").window).toBe("30d");
  });

  test("anything else is refused with the shape named", () => {
    const asked = windowOf("yesterday");

    expect(asked.error).toContain("1d, 7d, 30d");
  });
});

describe("searchNews", () => {
  test("the feed's items become ranked headlines under the query", async () => {
    const outcome = await searchNews({
      query: "ranked headlines",
      load: answering(
        feed([
          item("One", "Sat, 14 Nov 2026 15:42:34 GMT"),
          item("Two", "Sat, 14 Nov 2026 12:00:00 GMT", "Bloomberg"),
        ]),
      ),
    });

    expect(outcome.status).toBe("ok");
    expect(outcome.headlines.map((row) => row.source)).toEqual([
      "Reuters",
      "Bloomberg",
    ]);
    expect(outcome.text).toContain(
      '2 headlines for "ranked headlines" in the last 1 day',
    );
  });

  test("the cap cuts the list, and the answer states no count of the cut", async () => {
    const outcome = await searchNews({
      query: "a capped list",
      limit: 2,
      load: answering(
        feed([
          item("One", ""),
          item("Two", ""),
          item("Three", ""),
          item("Four", ""),
        ]),
      ),
    });

    expect(outcome.headlines).toHaveLength(2);
    expect(outcome.notShown).toBe(2);

    expect(outcome.text).not.toContain("not shown");
  });

  test("nothing written is an empty answer with its reason, not a failure", async () => {
    const outcome = await searchNews({
      query: "a company nobody mentions",
      load: answering(feed([])),
    });

    expect(outcome.status).toBe("no-results");
    expect(outcome.text).toContain("No headlines");
  });

  test("a body that is not a feed is a failure the caller can tell from a quiet day", async () => {
    const outcome = await searchNews({
      query: "a consent wall",
      load: async () => ({
        code: 200,
        body: "<html><body>consent wall</body></html>",
        error: "",
      }),
    });

    expect(outcome.status).toBe("failed");
    expect(outcome.error).toContain("not a feed");
  });

  test("a feed that did not answer is a failure with the service's words", async () => {
    const outcome = await searchNews({
      query: "a feed that is silent",
      load: async () => ({ code: 0, body: "", error: "no answer in 20000ms" }),
    });

    expect(outcome.status).toBe("failed");
    expect(outcome.error).toContain("did not answer");
  });

  test("an unparseable window never reaches the feed", async () => {
    let asks = 0;
    const count: FeedLoader = async () => {
      asks += 1;
      return { code: 200, body: feed([]), error: "" };
    };

    const outcome = await searchNews({
      query: "an unparseable window",
      when: "a week",
      load: count,
    });

    expect(outcome.status).toBe("failed");
    expect(asks).toBe(0);
  });

  test("the same query asked twice inside the window is answered from the cache", async () => {
    let asks = 0;
    const count: FeedLoader = async () => {
      asks += 1;
      return { code: 200, body: feed([item("Cached", "")]), error: "" };
    };

    await searchNews({ query: "a subject asked twice", load: count });
    const second = await searchNews({
      query: "a subject asked twice",
      load: count,
    });

    expect(asks).toBe(1);
    expect(second.cached).toBe(true);
    expect(second.headlines[0]?.title).toContain("Cached");
  });
});

describe("the answer's wording", () => {
  test("the window is said in the answer, because an undated news list reads stale", () => {
    expect(windowPhrase("1d")).toBe("the last 1 day");
    expect(windowPhrase("7d")).toBe("the last 7 days");
    expect(windowPhrase("2w")).toBe("the last 2 weeks");
  });

  test("a row carries its outlet and its age, and whichever the feed omitted", () => {
    const now = Date.parse("2026-11-14T18:00:00.000Z");

    expect(
      metaOf(
        {
          rank: 1,
          title: "One",
          source: "Reuters",
          host: "reuters.com",
          url: "u",
          published: "2026-11-14T15:00:00.000Z",
        },
        now,
      ),
    ).toBe("Reuters · 3h ago");

    expect(
      metaOf(
        {
          rank: 1,
          title: "One",
          source: "",
          host: "example.com",
          url: "u",
          published: "",
        },
        now,
      ),
    ).toBe("example.com");
  });

  test("an empty list says what was asked and over what window", () => {
    expect(headlinesText("apple", "7d", [])).toContain(
      'No headlines for "apple" in the last 7 days',
    );
  });
});
