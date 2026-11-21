import { describe, expect, test } from "bun:test";

import { hostOf, urlLabel } from "./urlText";

const DOC_URL =
  "https://docs.rs/photon/latest/photon/imageops/orientation/index.html";

describe("a host", () => {
  test("www. is noise", () => {
    expect(hostOf("https://www.example.com/a/b")).toBe("example.com");
  });

  test("a URL that is not one answers with nothing", () => {
    expect(hostOf("./not-a-url")).toBe("");
  });
});

describe("a URL written for one line", () => {
  test("the scheme and www. come off, and a URL with room is untouched", () => {
    expect(urlLabel("https://docs.rs/photon", 80)).toBe("docs.rs/photon");
    expect(urlLabel("http://www.w3.org/Style/CG", 80)).toBe("w3.org/Style/CG");
  });

  test("the middle gives way, and the last path segments stay", () => {
    expect(urlLabel(DOC_URL, 40)).toBe("docs.rs/…/orientation/index.html");

    expect(urlLabel(DOC_URL, DOC_URL.length - 8)).toBe(DOC_URL.slice(8));
  });

  test("a budget with no path left still names the site", () => {
    expect(urlLabel(DOC_URL, 12)).toBe("docs.rs/…");
  });

  test("a budget that will not hold the host clips the host rather than losing it", () => {
    expect(urlLabel(DOC_URL, 4)).toBe("doc…");
  });

  test("something that is not a URL is left as it was written", () => {
    expect(urlLabel("docs/plain/path.md", 80)).toBe("docs/plain/path.md");
    expect(urlLabel("  https://example.com/x  ", 80)).toBe("example.com/x");
  });

  test("a query belongs to the page's name and gains no slash of its own", () => {
    expect(urlLabel("https://duckduckgo.com/?q=tree+sitter+wasm", 40)).toBe(
      "duckduckgo.com/?q=tree+sitter+wasm",
    );

    expect(urlLabel("https://duckduckgo.com/?q=tree+sitter+wasm", 24)).toBe(
      "duckduckgo.com/…",
    );
  });
});
