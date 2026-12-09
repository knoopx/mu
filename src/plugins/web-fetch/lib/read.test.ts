import { fakeDisk } from "../../../../test/disk";
import { readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { beforeEach, describe, expect, test } from "vitest";

import { fetchWebPage } from "./read";
import { pageTextOf } from "./clean";
import { MAX_PAGE_CHARS, MAX_PREVIEW_LINES } from "../constants";

// Set before every test: the run pins the environment back between tests,
// and a module-scope override would land on another file's tests under a
// runner that collects every file before running any.
const cacheDir = fakeDisk.folder("mu-webfetch");
const tmpDir = fakeDisk.folder("mu-webfetch-tmp");
beforeEach(() => {
  process.env["XDG_CACHE_HOME"] = cacheDir;
  process.env["TMPDIR"] = tmpDir;
});

const counting = (page: string) => {
  let calls = 0;
  return {
    calls: () => calls,
    load: async () => {
      calls += 1;
      return page;
    },
  };
};

describe("fetchWebPage", () => {
  test("a page is fetched once and kept for the rest of the day", async () => {
    const page = counting("# Nushell\n\nopen ./cities.csv | first 5");

    const first = await fetchWebPage({
      url: "example.com/one",
      load: page.load,
    });
    const second = await fetchWebPage({
      url: "example.com/one",
      load: page.load,
    });

    expect(page.calls()).toBe(1);
    expect(first.cached).toBe(false);
    expect(second.cached).toBe(true);
    expect(second.page).toBe(first.page);
    expect(second.host).toBe("example.com");
  });

  test("a fragment on the end is the same page, not a second fetch", async () => {
    const page = counting("# Pricing\n\nannual is cheaper");

    await fetchWebPage({
      url: "https://example.com/two#annual",
      load: page.load,
    });
    const top = await fetchWebPage({
      url: "https://example.com/two",
      load: page.load,
    });

    expect(page.calls()).toBe(1);
    expect(top.cached).toBe(true);
    expect(top.url).toBe("https://example.com/two");
  });

  test("a page that gave no text is answered as empty and not kept", async () => {
    const page = counting("   \n\n \n");

    const first = await fetchWebPage({
      url: "example.com/three",
      load: page.load,
    });
    const second = await fetchWebPage({
      url: "example.com/three",
      load: page.load,
    });

    expect(first.status).toBe("empty");
    expect(first.chars).toBe(0);
    expect(first.excerpt).toEqual([]);
    expect(page.calls()).toBe(2);
    expect(second.cached).toBe(false);
  });

  test("a page that fits answers with all of it and keeps no file", async () => {
    const read = await fetchWebPage({
      url: "example.com/short",
      load: async () => "# Short\n\nnothing to cut here",
    });

    expect(read.truncated).toBe(false);
    expect(read.fullPath).toBeUndefined();
  });

  test("a long page answers with its opening and says how big it was", async () => {
    const whole = `# Title\n\n${"a line of prose in the document\n".repeat(4_000)}`;

    const read = await fetchWebPage({
      url: "example.com/four",
      load: async () => whole,
    });

    expect(read.status).toBe("ok");
    expect(read.truncated).toBe(true);
    expect(read.page.length).toBeLessThanOrEqual(MAX_PAGE_CHARS);
    expect(read.chars).toBeGreaterThan(MAX_PAGE_CHARS);

    expect(read.lines).toBe(pageTextOf(whole).split("\n").length);
    expect(read.page.split("\n").length).toBeLessThan(read.lines);
    expect(read.excerpt.length).toBe(MAX_PREVIEW_LINES);
    expect(read.excerpt[0]).toBe("# Title");
  });

  test("a cut page is kept whole in a file the answer can point at", async () => {
    const whole = `# Long\n\n${"a line of prose in the document\n".repeat(4_000)}`;

    const read = await fetchWebPage({
      url: "example.com/kept",
      load: async () => whole,
    });

    const path = read.fullPath ?? "";
    expect(path.startsWith(join(tmpdir(), "mu-webpage-"))).toBe(true);
    expect(readFileSync(path, "utf8")).toBe(pageTextOf(whole));
    expect(read.page.length).toBeLessThan(readFileSync(path, "utf8").length);
  });

  test("a cut page read from the cache still gives a file to read", async () => {
    const whole = `# Again\n\n${"a line of prose in the document\n".repeat(4_000)}`;

    const first = await fetchWebPage({
      url: "example.com/kept-again",
      load: async () => whole,
    });
    const second = await fetchWebPage({
      url: "example.com/kept-again",
      load: async () => whole,
    });

    expect(second.cached).toBe(true);
    expect(second.truncated).toBe(true);
    expect(readFileSync(second.fullPath ?? "", "utf8")).toBe(
      pageTextOf(whole),
    );
    expect(second.fullPath).not.toBe(first.fullPath);
  });

  test("a kept page that cannot be written does not lose the page", async () => {
    const blocked = join(tmpdir(), "not-a-folder");
    writeFileSync(blocked, "a file where a folder should be");
    const TMP_BEFORE = process.env["TMPDIR"];
    process.env["TMPDIR"] = join(blocked, "deeper");

    const whole = `# Blocked\n\n${"a line of prose in the document\n".repeat(4_000)}`;
    const read = await fetchWebPage({
      url: "example.com/blocked",
      load: async () => whole,
    });

    process.env["TMPDIR"] = TMP_BEFORE;

    expect(read.status).toBe("ok");
    expect(read.truncated).toBe(true);
    expect(read.fullPath).toBeUndefined();
  });

  test("a page that could not be read is a failure, not an empty page", async () => {
    await expect(
      fetchWebPage({
        url: "https://no-such-site.invalid/",
        load: async () => {
          throw new Error("The page could not be read: no route");
        },
      }),
    ).rejects.toThrow("no route");
  });

  test("a URL that is not a page never reaches the browser", async () => {
    const page = counting("never read");

    await expect(
      fetchWebPage({ url: "file:///etc/hosts", load: page.load }),
    ).rejects.toThrow(/local file/);
    expect(page.calls()).toBe(0);
  });
});
