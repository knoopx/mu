import { describe, expect, test } from "vitest";

import { FETCH_COMMAND_NAME, MAX_PAGE_CHARS } from "../constants";
import type { ToolTranscriptItem } from "../../core/lib/agent/transcriptState";
import type { WebFetchDetails } from "../types";
import { fetchPreviewOf } from "./preview";

const URL =
  "https://docs.rs/photon/latest/photon/imageops/orientation/index.html";

const PAGE_LINES = 23;
const QUOTED = 6;

function page(over: Partial<WebFetchDetails> = {}): WebFetchDetails {
  return {
    url: URL,
    host: "docs.rs",
    status: "ok",
    page: "# Orientation in photon",
    chars: 886,
    lines: PAGE_LINES,
    truncated: false,
    cached: false,
    excerpt: Array.from({ length: QUOTED }, (_, i) => `line ${String(i)}`),
    elapsedMs: 1_640,
    ...over,
  };
}

function call(over: Partial<ToolTranscriptItem> = {}): ToolTranscriptItem {
  return {
    kind: "tool",
    id: "call-fetch",
    toolCallId: "call-fetch",
    name: FETCH_COMMAND_NAME,
    args: { url: URL },
    status: "ok",
    output: "",
    details: page(),
    ...over,
  };
}

describe("a settled page read", () => {
  test("the header names the page and its figures, and the URL keeps its tail", () => {
    const line = fetchPreviewOf(call());

    expect(line).toBe(
      "docs.rs/photon/latest/photon/imageops/orientation/index.html · " +
        "886 characters · 23 lines",
    );
  });

  test("the counts outlive the clip, whatever the URL costs", () => {
    const line = fetchPreviewOf(
      call({
        args: {
          url: "https://docs.rs/photon/latest/photon/imageops/orientation/index.html?utf8=%E2%9C%93#a-very-long-anchor-indeed",
        },
      }),
    );

    expect(line).toContain("23 lines");
    expect(line).not.toContain("not shown");
    expect(line.length).toBeLessThanOrEqual(96);
    expect(line.startsWith("docs.rs/")).toBe(true);
  });

  test("what the page ran to rides the header, so the card never counts itself", () => {
    const line = fetchPreviewOf(
      call({ details: page({ cached: true, truncated: true, lines: 4 }) }),
    );

    expect(line).toContain(`first ${String(MAX_PAGE_CHARS)} shown`);
    expect(line).toContain("from cache");

    expect(line).not.toContain("more lines not shown");
  });
});

describe("a page read that is not a settled one", () => {
  test("a read still running names the page, and says nothing else", () => {
    expect(
      fetchPreviewOf(call({ status: "running", details: undefined })),
    ).toBe("docs.rs/photon/latest/photon/imageops/orientation/index.html");
  });

  test("a read that refused names the page and says failed", () => {
    const line = fetchPreviewOf(
      call({ status: "error", output: "The page could not be read" }),
    );

    expect(line).toBe(
      "docs.rs/photon/latest/photon/imageops/orientation/index.html · failed",
    );
  });

  test("a page with no text says so once, and measures nothing", () => {
    const line = fetchPreviewOf(
      call({
        details: page({ status: "empty", chars: 0, lines: 0, excerpt: [] }),
      }),
    );

    expect(line).toBe(
      "docs.rs/photon/latest/photon/imageops/orientation/index.html · no text",
    );
  });
});
