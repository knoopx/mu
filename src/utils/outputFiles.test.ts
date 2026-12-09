import { readFileSync, statSync } from "node:fs";
import { describe, expect, test } from "vitest";

import { writeOutputFile } from "./outputFiles";

describe("writeOutputFile", () => {
  test("the file holds what was written and answers with its own path", async () => {
    const path = await writeOutputFile(
      "mu-test-output",
      ".md",
      "# whole page\n",
    );

    expect(path).toMatch(/mu-test-output-[0-9a-f]{16}\.md$/);
    expect(readFileSync(path, "utf8")).toBe("# whole page\n");
  });

  test("only the user may read the file", async () => {
    const path = await writeOutputFile("mu-test-output", ".md", "private");
    expect(statSync(path).mode & 0o777).toBe(0o600);
  });

  test("two calls keep two files", async () => {
    const first = await writeOutputFile("mu-test-output", ".md", "a");
    const second = await writeOutputFile("mu-test-output", ".md", "b");
    expect(first).not.toBe(second);
  });
});
