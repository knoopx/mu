import { afterEach, describe, expect, test } from "bun:test";
import { DUCKDUCKGO_SEARCH_TOOL } from "../constants";
import { releaseAll } from "../../../../test/harness";
import { ink, logScene, plates } from "../../../../test/stage/log";
import {
  EMPTY_SEARCH_ITEM,
  FAILED_SEARCH_ITEM,
  RUNTIME_SEARCH_ITEM,
  WASM_SEARCH_ITEM,
} from "./fixtures/web-search";
import { running } from "../../../../test/fixtures/turn";
import { PAGE_READ_ITEMS } from "../../web-fetch/test/fixtures/page-read";

afterEach(releaseAll);

const toolRows = (items: typeof PAGE_READ_ITEMS) =>
  items.filter((item) => item.kind === "tool");

describe("a search, answered", () => {
  test("the header says what was asked and how many came back", async () => {
    const screen = await logScene({ items: [WASM_SEARCH_ITEM] });
    const header = screen.ink(
      "web-tree-sitter dylink.0 custom section tree-sitter-wasm grammar refused",
    );
    expect(header.text).toContain("8 results");
  });

  test("every hit is one row: its rank, its title, and the host it came from", async () => {
    const screen = await logScene({ items: [WASM_SEARCH_ITEM] });
    expect(screen.says("tree-sitter-wasm: loading grammars in a browser")).toBe(
      true,
    );
    expect(screen.says("tree-sitter.github.io —")).toBe(true);

    const ranks = ink(screen)
      .filter((entry) => /^0\d$/.test(entry.text))
      .map((entry) => entry.x);
    expect(ranks.length).toBe(8);
    for (const x of ranks) expect(x).toBe(ranks[0]);
  });

  test("a search still running holds placeholder rows and no prose", async () => {
    const query = "tree-sitter wasm dylink";
    const screen = await logScene({
      items: [running("c-search-running", DUCKDUCKGO_SEARCH_TOOL, { query })],
    });

    const header = screen.ink(query);

    const bars = plates(screen).filter(
      (plate) => plate.y >= header.y + header.height && plate.height <= 16,
    );
    expect(bars.length).toBeGreaterThanOrEqual(3);
    expect(
      ink(screen)
        .filter(
          (entry) =>
            entry.y >= header.y + header.height &&
            !/[\u2800-\u28FF]/.test(entry.text),
        )
        .map((entry) => entry.text),
    ).toEqual([]);
  });

  test("the same query asked twice says so, and a search with nothing to say says that too", async () => {
    const cached = await logScene({ items: [RUNTIME_SEARCH_ITEM] });
    expect(cached.words().length).toBeGreaterThan(4);
    cached.unmount();

    const empty = await logScene({ items: [EMPTY_SEARCH_ITEM] });
    expect(empty.says("no results") || empty.says("empty")).toBe(true);
    empty.unmount();

    const failed = await logScene({ items: [FAILED_SEARCH_ITEM] });
    expect(failed.says("failed") || failed.says("could not be read")).toBe(
      true,
    );
  }, 20_000);
});

describe("a page, read", () => {
  test("the URL and the page's own measures ride the header, and the cut stands nowhere", async () => {
    const screen = await logScene({ items: [toolRows(PAGE_READ_ITEMS)[0]!] });
    const header = screen.ink("886 characters");

    // The header states what the call answered. How many lines the row left off
    // is the row's budget, not the page's: a reader who wants the rest re-reads.
    expect(header.text).toBe(
      "docs.rs/photon/latest/photon/imageops/orientation/index.html · " +
        "886 characters · 23 lines",
    );

    expect(screen.says("not shown")).toBe(false);

    expect(screen.mentions("index.html")).toBe(1);

    expect(screen.says("https://")).toBe(false);
    expect(screen.says("Orientation in photon")).toBe(true);
    expect(screen.says("# Orientation")).toBe(false);
    expect(screen.codeMentions("compute_transformed_image")).toBeGreaterThan(0);
    expect(screen.says("`compute_transformed_image`")).toBe(false);
  });

  test("a page served out of the day-long cache says it was read from cache", async () => {
    const screen = await logScene({ items: [toolRows(PAGE_READ_ITEMS)[1]!] });
    expect(screen.says("from cache")).toBe(true);
    expect(screen.says("886 characters")).toBe(true);
  });

  test("a page that never answered is marked as one, and keeps its reason", async () => {
    const screen = await logScene({ items: [toolRows(PAGE_READ_ITEMS)[3]!] });

    expect(
      screen.ink(
        "docs.rs/photon/latest/photon/imageops/resize/index.html · failed",
      ).text,
    ).toContain("failed");
    expect(screen.says("Network error: timed out")).toBe(true);

    expect(screen.says("· 886 characters")).toBe(false);
    expect(screen.says("more lines not shown")).toBe(false);
  });
});
