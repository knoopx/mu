// The browser tools drive a browser that is really open, through `bruvtab`, and read
// the browser's own `places.sqlite` through `sqlite3`. Both leave the process the
// same way — through `runCommand` in `lib/cli` — so that is where these tests stand:
// the tool, its figure and its answer all run for real, and only the process answers
// what a test says it should.
import { beforeEach, describe, expect, test, vi } from "vitest";
import { FAKE_HOME, fakeDisk } from "../../../../test/disk";
import type { CommandOutcome } from "../types";
import { browserBookmarksCommand } from "./browserBookmarks";
import { browserCloseCommand } from "./browserClose";
import { browserEvalCommand } from "./browserEval";
import { browserHistoryCommand } from "./browserHistory";
import { browserHtmlCommand } from "./browserHtml";
import { browserNavigateCommand } from "./browserNavigate";
import { browserOpenCommand } from "./browserOpen";
import { browserScreenshotCommand } from "./browserScreenshot";
import { browserTabsCommand } from "./browserTabs";
import { browserTextCommand } from "./browserText";

interface Spawn {
  binary: string;
  args: readonly string[];
}

const PLACES = `${FAKE_HOME}/.mozilla/firefox/default/places.sqlite`;

const seam = vi.hoisted(() => {
  const spawned: Spawn[] = [];
  let answer: ((spawn: Spawn) => Partial<CommandOutcome>) | null = null;
  return {
    spawned,
    answerWith(next: ((spawn: Spawn) => Partial<CommandOutcome>) | null): void {
      answer = next;
    },
    reset(): void {
      spawned.length = 0;
      answer = null;
    },
    run(request: Spawn): Promise<CommandOutcome> {
      spawned.push({ binary: request.binary, args: [...request.args] });
      return Promise.resolve({
        stdout: "",
        stderr: "",
        code: 0,
        missing: false,
        timedOut: false,
        ...answer?.(request),
      });
    },
  };
});

vi.mock("../lib/cli", () => ({
  runCommand: (request: Spawn): Promise<CommandOutcome> => seam.run(request),
}));

async function call(
  command: unknown,
  params: Record<string, unknown>,
): Promise<{ text: string; details: Record<string, unknown> }> {
  const execute = (command as { execute: (...args: unknown[]) => Promise<unknown> })
    .execute;
  const result = (await execute("call", params, undefined, undefined, {})) as {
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

const tab = (id: string, over: Record<string, unknown> = {}): string =>
  JSON.stringify([{ id, title: "Docs", url: "https://example.com", ...over }]);

const page = (body: string): string =>
  `a.1.1\tDocs\thttps://example.com\t${body}`;

beforeEach(() => {
  seam.reset();
  fakeDisk.drop(`${FAKE_HOME}/.mozilla`);
});

describe("browser-tabs", () => {
  test("it lists the open tabs and names the browser they belong to", async () => {
    seam.answerWith(() => ({ stdout: tab("a.1.1") }));
    const answer = await call(browserTabsCommand, {});
    expect(answer.details.status).toBe("ok");
    expect(answer.details.browser).toBe("browser a");
    expect(answer.text).toContain("browser a has 1 tab open");
    expect(answer.text).toContain("a.1.1");
  });

  test("it says so when no browser client answered", async () => {
    seam.answerWith(() => ({ missing: true }));
    const answer = await call(browserTabsCommand, {});
    expect(answer.details.status).toBe("missing");
    expect(answer.text).toContain("bruvtab is not on PATH");
  });

  test("it says how many tabs the limit left out", async () => {
    seam.answerWith(() => ({
      stdout: JSON.stringify([
        { id: "a.1.1" },
        { id: "a.1.2" },
        { id: "a.1.3" },
      ]),
    }));
    const answer = await call(browserTabsCommand, { limit: 1 });
    expect(answer.details.total).toBe(3);
    expect(answer.details.omitted).toBe(2);
    expect(answer.text).toContain("2 tabs not listed");
  });
});

describe("browser-open", () => {
  test("it refuses when no URL was given", async () => {
    const answer = await call(browserOpenCommand, { urls: ["   "] });
    expect(answer.details.status).toBe("failed");
    expect(answer.text).toContain("no URL to open");
    expect(seam.spawned).toHaveLength(0);
  });

  test("it opens each URL in a new tab of the real browser", async () => {
    const answer = await call(browserOpenCommand, {
      urls: ["https://example.com", "https://mu.dev"],
    });
    expect(answer.details.status).toBe("ok");
    expect(answer.details.opened).toBe(2);
    expect(seam.spawned[0]?.args).toEqual([
      "--firefox",
      "open",
      "https://example.com",
      "https://mu.dev",
    ]);
  });

  test("it names the window the tabs were opened in", async () => {
    const answer = await call(browserOpenCommand, {
      urls: ["https://example.com"],
      window: "a.1",
    });
    expect(answer.details.window).toBe("a.1");
    expect(seam.spawned[0]?.args).toContain("a.1");
    expect(answer.text).toContain("in window a.1");
  });
});

describe("browser-close", () => {
  test("it refuses when nothing was named to close", async () => {
    const answer = await call(browserCloseCommand, {});
    expect(answer.details.status).toBe("failed");
    expect(answer.text).toContain("nothing to close");
    expect(seam.spawned).toHaveLength(0);
  });

  test("it closes the tabs it was named", async () => {
    const answer = await call(browserCloseCommand, {
      tab_ids: ["a.1.1", "a.1.2"],
    });
    expect(answer.details.status).toBe("ok");
    expect(answer.details.closed).toBe(2);
    expect(seam.spawned[0]?.args).toEqual([
      "--firefox",
      "close",
      "a.1.1",
      "a.1.2",
    ]);
  });

  test("it sweeps every audible tab when asked to", async () => {
    const answer = await call(browserCloseCommand, { playing: true });
    expect(answer.details.closed).toBe(1);
    expect(answer.details.value).toBe("every audible tab");
    expect(seam.spawned[0]?.args).toContain("--playing");
  });
});

describe("browser-navigate", () => {
  test("it refuses a call with no tab named", async () => {
    const answer = await call(browserNavigateCommand, {
      tab_id: "",
      url: "https://example.com",
    });
    expect(answer.details.status).toBe("failed");
    expect(answer.text).toContain("no tab named");
  });

  test("it refuses a call with no URL to load", async () => {
    const answer = await call(browserNavigateCommand, {
      tab_id: "a.1.1",
      url: "  ",
    });
    expect(answer.details.status).toBe("failed");
    expect(answer.text).toContain("no URL to load");
  });

  test("it points the named tab at the new address", async () => {
    const answer = await call(browserNavigateCommand, {
      tab_id: "a.1.1",
      url: "https://mu.dev",
    });
    expect(answer.details.status).toBe("ok");
    expect(answer.text).toContain("tab a.1.1 now shows https://mu.dev");
    expect(seam.spawned[0]?.args).toEqual([
      "--firefox",
      "navigate",
      "a.1.1",
      "https://mu.dev",
    ]);
  });
});

describe("browser-text and browser-html", () => {
  test("browser-text reads the tab it was named and answers with its body", async () => {
    seam.answerWith(() => ({ stdout: page("Hello browser") }));
    const answer = await call(browserTextCommand, { tab_ids: ["a.1.1"] });
    expect(answer.details.status).toBe("ok");
    expect(seam.spawned[0]?.args).toEqual(["--firefox", "text", "a.1.1"]);
    expect(answer.text).toContain("=== a.1.1 · https://example.com");
    expect(answer.text).toContain("Hello browser");
  });

  test("browser-html asks for markup rather than text", async () => {
    seam.answerWith(() => ({ stdout: page("<p>Hi</p>") }));
    await call(browserHtmlCommand, { tab_ids: ["a.1.1"] });
    expect(seam.spawned[0]?.args).toEqual(["--firefox", "html", "a.1.1"]);
  });

  test("it says what the browser answered when the read failed", async () => {
    seam.answerWith(() => ({ stderr: "no such tab", code: 1 }));
    const answer = await call(browserTextCommand, { tab_ids: ["a.1.1"] });
    expect(answer.details.status).toBe("failed");
    expect(answer.text).toContain("bruvtab said: no such tab");
  });

  test("it cuts a page at the limit and says the rest was left out", async () => {
    seam.answerWith(() => ({ stdout: page("x".repeat(500)) }));
    const answer = await call(browserTextCommand, {
      tab_ids: ["a.1.1"],
      max_chars: 20,
    });
    const pages = answer.details.pages as { truncated: boolean; body: string }[];
    expect(pages[0]?.truncated).toBe(true);
    expect(pages[0]?.body).toBe(`${"x".repeat(20)}…`);
  });
});

describe("browser-eval", () => {
  test("it refuses an empty expression", async () => {
    const answer = await call(browserEvalCommand, { expression: "  " });
    expect(answer.details.status).toBe("failed");
    expect(answer.text).toContain("no expression to evaluate");
    expect(seam.spawned).toHaveLength(0);
  });

  test("it answers with the value the page gave", async () => {
    seam.answerWith(() => ({ stdout: '"Docs"' }));
    const answer = await call(browserEvalCommand, { expression: "document.title" });
    expect(answer.details.status).toBe("ok");
    expect(answer.details.value).toBe("Docs");
    expect(answer.text).toContain("the page answered");
  });

  test("it runs the expression in the tab it was named", async () => {
    seam.answerWith(() => ({ stdout: "2" }));
    await call(browserEvalCommand, { expression: "1+1", tab: "a.1.2" });
    expect(seam.spawned[0]?.args).toEqual([
      "--firefox",
      "eval",
      "1+1",
      "a.1.2",
    ]);
  });
});

describe("browser-screenshot", () => {
  test("it writes the PNG and answers with what it wrote", async () => {
    seam.answerWith(() => ({
      stdout: JSON.stringify({ data: "cG5n", tab: "a.1.1", window: "a.1" }),
    }));
    const answer = await call(browserScreenshotCommand, { path: "shots/one.png" });
    expect(answer.details.status).toBe("ok");
    expect(answer.details.bytes).toBe(3);
    expect(answer.details.window).toBe("a.1");
  });

  test("it says so when the browser answered with no image", async () => {
    seam.answerWith(() => ({ stdout: "{}" }));
    const answer = await call(browserScreenshotCommand, {});
    expect(answer.details.status).toBe("failed");
    expect(answer.text).toContain("no image");
  });
});

describe("browser-bookmarks", () => {
  test("it says so when the profile database is not there", async () => {
    const answer = await call(browserBookmarksCommand, {});
    expect(answer.details.status).toBe("failed");
    expect(answer.text).toContain("no Firefox profile database");
    expect(seam.spawned).toHaveLength(0);
  });

  test("it reads the saved pages, newest first, with their domain", async () => {
    fakeDisk.hold(PLACES, "");
    seam.answerWith(() => ({
      stdout: JSON.stringify([
        { url: "https://mu.dev/", title: "mu", added: 1_700_000_000_000_000 },
      ]),
    }));
    const answer = await call(browserBookmarksCommand, {});
    expect(answer.details.status).toBe("ok");
    const rows = answer.details.bookmarks as { domain: string; added: string }[];
    expect(rows[0]?.domain).toBe("mu.dev");
    expect(rows[0]?.added).toBe("2023-11-14");
    expect(answer.text).toContain("mu read");
  });

  test("it names the profile it was pointed at when that one is missing", async () => {
    const answer = await call(browserBookmarksCommand, { profile: "nowhere" });
    expect(answer.details.status).toBe("failed");
    expect(answer.text).toContain("nowhere");
  });
});

describe("browser-history", () => {
  test("it says so when the profile database is not there", async () => {
    const answer = await call(browserHistoryCommand, { query: "mu" });
    expect(answer.details.status).toBe("failed");
    expect(answer.text).toContain("no Firefox profile database");
    expect(seam.spawned).toHaveLength(0);
  });

  test("it reads the visits, most recent first", async () => {
    fakeDisk.hold(PLACES, "");
    seam.answerWith((spawn) =>
      spawn.args[0] === "-noheader"
        ? { stdout: "1700000000000000" }
        : {
            stdout: JSON.stringify([
              {
                url: "https://mu.dev/",
                title: "mu",
                visits: 4,
                last_visited: "2023-11-14T00:00:00",
              },
            ]),
          },
    );
    const answer = await call(browserHistoryCommand, { query: "mu" });
    expect(answer.details.status).toBe("ok");
    const rows = answer.details.history as { visits: number }[];
    expect(rows[0]?.visits).toBe(4);
    expect(answer.text).toContain("most recent first");
  });

  test("it refuses a search with no words in it", async () => {
    const answer = await call(browserHistoryCommand, { query: "   " });
    expect(answer.details.status).toBe("failed");
    expect(answer.text).toContain("no words to search for");
    expect(seam.spawned).toHaveLength(0);
  });
});