import { expect, test } from "bun:test";

import {
  clippedPage,
  pageBlockOf,
  pageOf,
  screenshotOf,
  valueOf,
} from "./page";

test("a page line is split into id, title, url and the rest as the body", () => {
  const page = pageOf(
    "a.1.3\tNushell\thttps://www.nushell.sh/\tGet\nstarted",
    "a.1.3",
  );

  expect(page.tabId).toBe("a.1.3");
  expect(page.title).toBe("Nushell");
  expect(page.url).toBe("https://www.nushell.sh/");
  expect(page.body).toBe("Get\nstarted");
  expect(page.chars).toBe(11);
});

test("markup keeps its tabs, since only the first three belong to the header", () => {
  const page = pageOf(
    "a.1.3\tT\thttps://x.test/\t<div>\t\t<img></div>",
    "a.1.3",
  );
  expect(page.body).toBe("<div>\t\t<img></div>");
});

test("a tab that answered with nothing reads as an empty page, not as its own title", () => {
  const page = pageOf("   ", "a.1.9");
  expect(page.body).toBe("");
  expect(page.chars).toBe(0);
  expect(page.tabId).toBe("a.1.9");
});

test("the cap marks the page as cut, and still reports the length it cut from", () => {
  const page = clippedPage(
    pageOf("a.1.3\tT\thttps://x.test/\t" + "x".repeat(50), "a.1.3"),
    10,
  );

  expect(page.body).toBe(`${"x".repeat(10)}…`);
  expect(page.truncated).toBe(true);
  expect(page.chars).toBe(50);
});

test("the header rule says which tab, how long the page is, and how much was shown", () => {
  const page = clippedPage(
    pageOf("a.1.3\tT\thttps://x.test/\t" + "y".repeat(30), "a.1.3"),
    12,
  );
  const block = pageBlockOf(page, 12);

  expect(
    block.startsWith(
      "=== a.1.3 · https://x.test/ · 30 characters · first 12 shown ===",
    ),
  );
  expect(block).toContain(`${"y".repeat(12)}…`);
});

test("an evaluated page value is read as JSON when it is JSON, and kept as text when it is not", () => {
  expect(valueOf('"the title"')).toBe("the title");
  expect(valueOf("42")).toBe("42");
  expect(valueOf('["a","b"]')).toBe('["a","b"]');
  expect(valueOf("not json at all")).toBe("not json at all");
  expect(valueOf("")).toBe("");
});

test("the screenshot drops the data-url prefix and keeps the tab it came from", () => {
  const shot = screenshotOf(
    JSON.stringify({
      data: "data:image/png;base64,AAAA",
      tab: 3,
      window: 1,
      api: "a",
    }),
  );

  expect(shot.data).toBe("AAAA");
  expect(shot.tab).toBe("3");
  expect(shot.window).toBe("1");
});

test("a screenshot answer that is not JSON is read as having no image", () => {
  expect(screenshotOf("Traceback (most recent call last)").data).toBe("");
});
