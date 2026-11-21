import { describe, expect, test } from "bun:test";

import { documentTargetOf, openDocumentLink } from "./openLink";

describe("what a document's link really asks for", () => {
  test("a web address goes out to the browser", () => {
    expect(documentTargetOf("https://example.com/a")).toEqual({
      kind: "web",
      url: "https://example.com/a",
    });
    expect(documentTargetOf("http://example.com").kind).toBe("web");
  });

  test("a picture or a file of this folder is a file, not a broken address", () => {
    expect(documentTargetOf("docs/screens/figures.png")).toEqual({
      kind: "file",
      path: "docs/screens/figures.png",
    });
    expect(documentTargetOf("./notes/other.md").kind).toBe("file");
    expect(documentTargetOf("/home/reader/notes.md")?.kind).toBe("file");
  });

  test("a mark inside the page it is read on leaves the page nowhere", () => {
    expect(documentTargetOf("#the-same-heading")).toEqual({ kind: "page" });
  });

  test("a link that names nothing, and a scheme with no way out, are refused", () => {
    expect(documentTargetOf("   ").kind).toBe("refused");
    expect(documentTargetOf("ftp://example.com/x").kind).toBe("refused");
    expect(documentTargetOf("mailto:reader@example.com").kind).toBe("refused");
  });
});

describe("a clicked link, opened", () => {
  test("a picture path is opened as a file, and never raised at the click", async () => {
    const opened = await openDocumentLink("docs/screens/not-a-picture.png");

    // The file is gone, which is said as a reason — not thrown as an error.
    expect(opened.ok).toBe(false);
    expect(opened.error ?? "").toContain("not-a-picture.png");
  });

  test("a file outside this folder is refused by name", async () => {
    const opened = await openDocumentLink("/etc/hostname");

    expect(opened.ok).toBe(false);
    expect(opened.error ?? "").toContain("not inside this folder");
  });

  test("a mark inside the page answers that there is nothing to open", async () => {
    expect((await openDocumentLink("#heading")).ok).toBe(true);
  });

  test("a scheme with no way out is refused before anything is started", async () => {
    const opened = await openDocumentLink("mailto:reader@example.com");

    expect(opened.ok).toBe(false);
    expect(opened.error ?? "").toBe(
      "not a web link: mailto:reader@example.com",
    );
  });
});
