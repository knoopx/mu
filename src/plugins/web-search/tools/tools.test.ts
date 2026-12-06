// Both search tools reach the web: DuckDuckGo through a headless browser that runs a
// script, Google News through an HTTP feed. Each test stands at that one door — the
// script's answer, or the feed's body — and lets the reading, ranking and shaping
// above it run for real. Every news subject is its own, because a feed is kept for a
// quarter of an hour and a kept feed would answer the next test instead.
import { beforeEach, describe, expect, test, vi } from "vitest";
import { evalPage } from "../lib/duckduckgo/browser";
import { duckduckgoSearchCommand } from "./duckduckgoSearch";
import { googleNewsSearchCommand } from "./googleNewsSearch";

vi.mock("../lib/duckduckgo/browser", () => ({ evalPage: vi.fn() }));

const script = vi.mocked(evalPage);
const fetched: string[] = [];
let feed: { body: string; code?: number } = { body: "", code: 200 };

async function call(
  command: unknown,
  params: Record<string, unknown>,
): Promise<{ text: string; details: Record<string, unknown> }> {
  const result = (await (
    command as { execute: (...args: unknown[]) => Promise<unknown> }
  ).execute("call", params, undefined, undefined, {} as never)) as {
    content: { type: string; text?: string }[];
    details: unknown;
  };
  return {
    text: result.content
      .map((part) => (part.type === "text" ? (part.text ?? "") : ""))
      .join("\n"),
    details: result.details as Record<string, unknown>,
  };
}

const item = (title: string, url: string, source: string): string =>
  `<item><title>${title}</title><link>${url}</link>` +
  `<source url="https://${source}">${source}</source>` +
  `<pubDate>Tue, 02 Jan 2024 09:00:00 GMT</pubDate></item>`;

// The channel carries a title of its own, so a feed with no items still parses as a
// feed with nothing in it, rather than as something that is not a feed.
const feedOf = (items: string): string =>
  `<?xml version="1.0"?><rss version="2.0"><channel><title>News</title>` +
  `<language>en-US</language>${items}</channel></rss>`;

beforeEach(() => {
  script.mockReset();
  fetched.length = 0;
  feed = { body: "", code: 200 };
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    fetched.push(String(input));
    return new Response(feed.body, { status: feed.code });
  }) as typeof fetch;
});

describe("duckduckgo-search", () => {
  test("it answers with ranked results, each a link the page can be read at", async () => {
    script.mockResolvedValue(
      JSON.stringify([
        { title: " mu docs", url: "https://mu.dev/", snippet: " Read it " },
      ]),
    );
    const answer = await call(duckduckgoSearchCommand, { query: "mu" });
    expect(answer.details.status).toBe("ok");
    const rows = answer.details.results as {
      rank: number;
      title: string;
      host: string;
      snippet: string;
    }[];
    expect(rows[0]).toMatchObject({
      rank: 1,
      title: "mu docs",
      host: "mu.dev",
      snippet: "Read it",
    });
    expect(answer.text).toContain("1 result for \"mu\"");
  });

  test("it says so when the engine found nothing", async () => {
    script.mockResolvedValue("[]");
    const answer = await call(duckduckgoSearchCommand, { query: "nothing here" });
    expect(answer.details.status).toBe("no-results");
    expect(answer.text).toContain("No results for \"nothing here\"");
  });

  test("it leaves out a result with no address and one it already has", async () => {
    script.mockResolvedValue(
      JSON.stringify([
        { title: "First", url: "https://mu.dev/" },
        { title: "No address", url: "" },
        { title: "Again", url: "https://mu.dev/" },
      ]),
    );
    const answer = await call(duckduckgoSearchCommand, { query: "mu" });
    expect(answer.details.count).toBe(1);
  });

  test("it stops at the limit it was given", async () => {
    script.mockResolvedValue(
      JSON.stringify(
        Array.from({ length: 5 }, (_, at) => ({
          title: `Result ${String(at + 1)}`,
          url: `https://mu.dev/${String(at + 1)}`,
        })),
      ),
    );
    const answer = await call(duckduckgoSearchCommand, { query: "mu", limit: 2 });
    expect(answer.details.count).toBe(2);
  });

  test("it asks the engine for the query it was given", async () => {
    script.mockResolvedValue("[]");
    await call(duckduckgoSearchCommand, { query: "  mu docs  " });
    expect(script.mock.calls[0]?.[0].url).toBe(
      "https://html.duckduckgo.com/html/?q=mu%20docs",
    );
    expect(script.mock.calls[0]?.[0].script).toContain("div.result");
  });

  test("it refuses a query with nothing in it", async () => {
    await expect(
      call(duckduckgoSearchCommand, { query: "   " }),
    ).rejects.toThrow("must not be empty");
    expect(script).not.toHaveBeenCalled();
  });
});

describe("google-news-search", () => {
  test("it answers with headlines, the outlet and a link to each", async () => {
    feed = {
      body: feedOf(item("A story", "https://news.example.com/a", "news.example.com")),
    };
    const answer = await call(googleNewsSearchCommand, { query: "headlines-one" });
    expect(answer.details.status).toBe("ok");
    const rows = answer.details.headlines as {
      rank: number;
      source: string;
      host: string;
    }[];
    expect(rows[0]).toMatchObject({ rank: 1, source: "news.example.com" });
    expect(answer.text).toContain("1 headline for \"headlines-one\"");
    expect(answer.text).toContain("https://news.example.com/a");
  });

  test("it asks the feed for the window it was given, and one when none was", async () => {
    feed = { body: feedOf("") };
    await call(googleNewsSearchCommand, { query: "window-asked", when: "7d" });
    const plain = await call(googleNewsSearchCommand, { query: "window-plain" });
    expect(fetched[0]).toContain("when%3A7d");
    expect(fetched[1]).toContain("when%3A1d");
    expect(plain.details.window).toBe("1d");
  });

  test("it says so when the feed holds nothing about the subject", async () => {
    feed = { body: feedOf("") };
    const answer = await call(googleNewsSearchCommand, { query: "feed-empty" });
    expect(answer.details.status).toBe("no-results");
    expect(answer.text).toContain("No headlines for \"feed-empty\"");
  });

  test("it refuses a window the feed cannot read", async () => {
    const answer = await call(googleNewsSearchCommand, {
      query: "window-bad",
      when: "soon",
    });
    expect(answer.details.status).toBe("failed");
    expect(answer.text).toContain("that is not a window");
    expect(fetched).toHaveLength(0);
  });

  test("it says what the feed answered when the feed refused", async () => {
    feed = { body: "nope", code: 500 };
    const answer = await call(googleNewsSearchCommand, { query: "feed-refused" });
    expect(answer.details.status).toBe("failed");
    expect(answer.text).toContain("the news feed answered HTTP 500");
  });

  test("it stops at the limit and says how many it left out", async () => {
    feed = {
      body: feedOf(
        Array.from(
          { length: 4 },
          (_, at) =>
            `<item><title>Story ${String(at + 1)}</title>` +
            `<link>https://news.example.com/${String(at + 1)}</link></item>`,
        ).join(""),
      ),
    };
    const answer = await call(googleNewsSearchCommand, {
      query: "feed-limited",
      limit: 2,
    });
    expect(answer.details.count).toBe(2);
    expect(answer.details.notShown).toBe(2);
  });
});