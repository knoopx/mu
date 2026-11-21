import { describe, expect, test } from "bun:test";

import { pageAnswer } from "./text";
import { MAX_PAGE_CHARS } from "../constants";
import type { WebFetchDetails } from "../types";

const read = (over: Partial<WebFetchDetails> = {}): WebFetchDetails => ({
  url: "https://docs.nushell.sh/book/loading_data.html",
  host: "docs.nushell.sh",
  status: "ok",
  page: "# Loading data\n\nopen ./cities.csv | first 5",
  chars: 4_812,
  lines: 96,
  truncated: false,
  cached: false,
  excerpt: ["# Loading data", "open ./cities.csv | first 5"],
  elapsedMs: 640,
  ...over,
});

describe("pageAnswer", () => {
  test("names the URL and the page's figures above the page", () => {
    const answer = pageAnswer(read());
    const [head, ...rest] = answer.split("\n\n");

    expect(head).toBe(
      "https://docs.nushell.sh/book/loading_data.html · 4812 characters · 96 lines",
    );

    expect(rest.join("\n\n")).toBe(read().page);
  });

  test("a capped page says it is capped", () => {
    const answer = pageAnswer(
      read({
        page: "x".repeat(MAX_PAGE_CHARS),
        truncated: true,
        chars: 90_000,
      }),
    );
    expect(answer).toContain(`first ${String(MAX_PAGE_CHARS)} characters`);
    expect(answer).toContain("90000 characters");
  });

  test("a cut page names the file that holds the whole page", () => {
    const answer = pageAnswer(
      read({
        page: "x".repeat(MAX_PAGE_CHARS),
        truncated: true,
        chars: 90_000,
        fullPath: "/tmp/mu-webpage-1a2b3c4d.md",
      }),
    );

    const parts = answer.split("\n\n");

    expect(parts[0]).toContain(`first ${String(MAX_PAGE_CHARS)} characters`);
    expect(parts[1]).toBe(
      "The whole page is kept at /tmp/mu-webpage-1a2b3c4d.md — read that file for the part cut here, rather than fetching the page again.",
    );
    expect(parts.at(-1)).toBe("x".repeat(MAX_PAGE_CHARS));
  });

  test("a page that was not cut names no file", () => {
    expect(pageAnswer(read())).not.toContain("kept at");
    expect(pageAnswer(read({ truncated: true, chars: 90_000 }))).not.toContain(
      "kept at",
    );
  });

  test("a cached read says the page did not cost a fetch", () => {
    expect(pageAnswer(read({ cached: true }))).toContain("from cache");
    expect(pageAnswer(read({ cached: false }))).not.toContain("from cache");
  });

  test("a page that gave no text is answered in words, not with a blank", () => {
    const answer = pageAnswer(
      read({ status: "empty", page: "", chars: 0, lines: 0 }),
    );
    expect(answer).toContain("No text came back");
    expect(answer).toContain("https://docs.nushell.sh/book/loading_data.html");
    expect(answer).not.toContain("\n\n");
  });
});
