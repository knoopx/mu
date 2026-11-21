import { expect, test } from "bun:test";

import {
  browserLabelOf,
  idsOf,
  looksLikeTabId,
  tabsOf,
  windowLabelOf,
} from "./tabs";

const TWO_TABS = JSON.stringify([
  {
    id: "a.1.2",
    windowId: 1,
    title: "Nushell :: Nushell",
    url: "https://www.nushell.sh/",
    active: false,
    audible: true,
    muted: false,
  },
  {
    id: "a.1.3",
    windowId: 1,
    title: "GitHub",
    url: "https://github.com/",
    active: true,
    playing: true,
    muted: true,
  },
]);

test("the tab list keeps the id, the page and what the tab is doing", () => {
  const tabs = tabsOf(TWO_TABS);

  expect(tabs.map((tab) => tab.id)).toEqual(["a.1.2", "a.1.3"]);
  expect(tabs[0]?.title).toBe("Nushell :: Nushell");
  expect(tabs[0]?.playing).toBe(true);
  expect(tabs[1]?.muted).toBe(true);
  expect(tabs[1]?.active).toBe(true);
});

test("a tab list that is empty or not JSON answers with no tabs", () => {
  expect(tabsOf("")).toEqual([]);
  expect(tabsOf("[]")).toEqual([]);
  expect(tabsOf("There should be at least one client connected: []")).toEqual(
    [],
  );
});

test("a tab row without an id is dropped, since no tool could name it", () => {
  const tabs = tabsOf(
    JSON.stringify([{ title: "no id", url: "https://x.test/" }]),
  );
  expect(tabs).toEqual([]);
});

test("whitespace in a title is folded, so a row reads as one line", () => {
  const tabs = tabsOf(
    JSON.stringify([
      { id: "a.1.9", title: "one\ntwo\tthree", url: "https://x.test/" },
    ]),
  );
  expect(tabs[0]?.title).toBe("one two three");
});

test("the ids and the window of a tab come out of the id itself", () => {
  const tabs = tabsOf(TWO_TABS);

  expect(idsOf(tabs)).toEqual(["a.1.2", "a.1.3"]);
  expect(windowLabelOf("a.1.2")).toBe("a.1");
  expect(browserLabelOf(tabs)).toBe("browser a");
  expect(browserLabelOf([])).toBe("the browser");
});

test("a bare number is not read as a tab id", () => {
  expect(looksLikeTabId("a.1.2")).toBe(true);
  expect(looksLikeTabId("nushell")).toBe(false);
  expect(looksLikeTabId("3")).toBe(false);
});
