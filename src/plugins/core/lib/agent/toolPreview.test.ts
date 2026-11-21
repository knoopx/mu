import { describe, expect, test } from "bun:test";

import { errorLineOf, headerLineOf, headerSnippet } from "./toolPreview";

describe("errorLineOf", () => {
  test("the first line of what the source said", () => {
    expect(
      errorLineOf(
        "GitHub's code search needs a signed-in account.\nRun gh auth login and ask again.",
      ),
    ).toBe("GitHub's code search needs a signed-in account.");
  });

  test("a blank first line is skipped, as a log reader skips it", () => {
    expect(
      errorLineOf("\n\nthe cadastre answered with a fault\nmore detail"),
    ).toBe("the cadastre answered with a fault");
  });

  test("an answer that said nothing has no line to show", () => {
    expect(errorLineOf("")).toBe("");
    expect(errorLineOf("   \n  ")).toBe("");
  });

  test("a figure with no error field is the same as an empty one", () => {
    expect(errorLineOf(undefined)).toBe("");
    expect(errorLineOf(null)).toBe("");
  });
});

describe("a header built from a call that wrote several lines", () => {
  const HEREDOC = [
    "cd /home/knoopx/Projects/gpuix-apps/mu && cat > /tmp/extcheck3.ts <<'EOF'",
    'import { z } from "zod";',
    "export const id = z.string();",
    "EOF",
  ].join("\n");

  test("the command prints one line, and the clip sits at the budget", () => {
    const line = headerLineOf(HEREDOC, ["json", "2 keys"]);

    expect(line.includes("\n")).toBe(false);

    expect(line.endsWith(" \u00b7 json \u00b7 2 keys")).toBe(true);

    expect(line.length).toBeLessThanOrEqual(96);
  });

  test("the padding around a scope goes, and inner runs of space become one", () => {
    expect(headerLineOf("  jj log   -r @-  ", ["3 changes"])).toBe(
      "jj log -r @- \u00b7 3 changes",
    );
    expect(headerSnippet("  first\n   second  ")).toBe("first second");
  });
});
