import { expect, test } from "bun:test";

import { NO_CLIENT, NOT_INSTALLED } from "./bridge";
import { answerOf } from "./answer";
import { figureOf } from "./figure";

const TABS = [
  {
    id: "a.1.2",
    window: 1,
    title: "Nushell",
    url: "https://www.nushell.sh/",
    playing: true,
    muted: false,
    active: false,
  },
  {
    id: "a.1.3",
    window: 1,
    title: "GitHub",
    url: "https://github.com/",
    playing: false,
    muted: true,
    active: true,
  },
];

test("the tab answer names the browser, counts the tabs once, and shows the ids", () => {
  const answer = answerOf(
    figureOf({
      action: "tabs",
      status: "ok",
      browser: "browser a",
      tabs: TABS,
      total: 2,
      limit: 50,
    }),
  );

  expect(answer).toContain("browser a has 2 tabs open");
  expect(answer).toContain("a.1.3");
  expect(answer.match(/open/g)?.length).toBe(1);
  expect(answer).toContain("browser-text");
});

test("tabs left out of the list are said to be left out", () => {
  const answer = answerOf(
    figureOf({
      action: "tabs",
      status: "ok",
      browser: "browser a",
      tabs: TABS,
      total: 9,
      omitted: 7,
      limit: 2,
    }),
  );

  expect(answer).toContain("7 tabs not listed");
});

test("no browser client is reported as a browser that is not open, not as an empty list", () => {
  expect(answerOf(figureOf({ action: "tabs", status: "empty" }))).toBe(
    NO_CLIENT,
  );
  expect(answerOf(figureOf({ action: "text", status: "empty" }))).toBe(
    NO_CLIENT,
  );
});

test("a missing bridge says what has to be installed", () => {
  const answer = answerOf(
    figureOf({ action: "tabs", status: "missing", error: NOT_INSTALLED }),
  );

  expect(answer).toContain("bruvtab is not on PATH");
});

test("opening and closing name what changed, in the words that were asked for", () => {
  const opened = answerOf(
    figureOf({ action: "open", status: "ok", opened: 3, window: "a.1" }),
  );
  const closed = answerOf(
    figureOf({
      action: "close",
      status: "ok",
      closed: 0,
      value: "every audible tab",
    }),
  );

  expect(opened).toContain("opened 3 tabs in window a.1");
  expect(closed).toContain("closed — every audible tab");
});

test("a page read carries the page itself and says where it was cut", () => {
  const answer = answerOf(
    figureOf({
      action: "text",
      status: "ok",
      limit: 10,
      pages: [
        {
          tabId: "a.1.3",
          title: "Nushell",
          url: "https://www.nushell.sh/",
          chars: 5_000,
          body: "Get started with Nush…",
          truncated: true,
        },
      ],
      total: 1,
    }),
  );

  expect(answer).toContain("1 tab read, 10 characters each at most");
  expect(answer).toContain(
    "=== a.1.3 · https://www.nushell.sh/ · 5000 characters · first 10 shown ===",
  );
  expect(answer).toContain("Get started with Nush…");
});

test("a saved page and a visited page say which database they came from", () => {
  const saved = answerOf(
    figureOf({
      action: "bookmarks",
      status: "ok",
      query: "nix",
      database: "~/.mozilla/firefox/knoopx/places.sqlite",
      bookmarks: [
        {
          title: "Nix",
          url: "https://nixos.org/",
          domain: "nixos.org",
          added: "2025-06-15",
        },
      ],
    }),
  );
  const nothing = answerOf(
    figureOf({ action: "history", status: "no-match", query: "comfyui" }),
  );

  expect(saved).toContain('1 bookmark matching "nix", newest first');
  expect(saved).toContain("mu read ~/.mozilla/firefox/knoopx/places.sqlite");
  expect(nothing).toContain('no visited page matches "comfyui"');
});

test("a screenshot answer names the file and its size", () => {
  const answer = answerOf(
    figureOf({
      action: "screenshot",
      status: "ok",
      tab: "a.1.3",
      path: "shots/home.png",
      bytes: 20_480,
    }),
  );

  expect(answer).toContain("wrote shots/home.png");
  expect(answer).toContain("20 kB");
});
