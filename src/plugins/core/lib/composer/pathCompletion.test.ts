import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { afterAll, describe, expect, test } from "vitest";

import { FAKE_TMP } from "../../../../../test/disk";

import {
  applyCompletion,
  completionPathOf,
  directorySummary,
  forgetPathListings,
  pathCompletionRows,
  pathStatusText,
  pathTokenOf,
  stripTrailingTab,
} from "./pathCompletion";

// One directory on disk, and a folder of its own for the tests that read the
// same folder twice: those watch what a listing holds between two keystrokes,
// and a name written under them would change the answer they are reading.
const root = mkdtempSync(join(FAKE_TMP, "mu-paths-"));
writeFileSync(join(root, "alpha.ts"), "");
writeFileSync(join(root, "README.md"), "");
const held = join(root, "held");
mkdirSync(held);
writeFileSync(join(held, "one.ts"), "");
const kept = join(root, "kept");
mkdirSync(kept);
writeFileSync(join(kept, "one.ts"), "");

afterAll(() => {
  rmSync(root, { recursive: true, force: true });
});

// The band is handed rows, and a row is one of three shapes: only the option and
// the theme carry a label, and a command carries a name. The listing is options.
const namesOf = (
  rows: Awaited<ReturnType<typeof pathCompletionRows>>,
): string[] => rows.map((row) => String("label" in row ? row.label : row.name));

describe("the token under the caret", () => {
  test("a bare word is not a path", () => {
    expect(pathTokenOf("hello there")).toBeNull();
  });

  test("a word holding a slash is a path", () => {
    expect(pathTokenOf("see src/lib")).toEqual({ token: "src/lib", start: 4 });
  });

  test("a slash-prefixed path is a path", () => {
    expect(pathTokenOf("open /home/x")).toEqual({ token: "/home/x", start: 5 });
  });

  test("a tilde is a path on its own", () => {
    expect(pathTokenOf("cd ~")).toEqual({ token: "~", start: 3 });
  });

  test("an at-sign belongs to the token", () => {
    expect(pathTokenOf("@src/")).toEqual({ token: "@src/", start: 0 });
  });

  test("a URL is left to whatever else wants it", () => {
    expect(pathTokenOf("https://example.com/a")).toBeNull();
  });

  test("the tabs a completion left behind are the tabs it is given", () => {
    expect(stripTrailingTab("src\t\t")).toBe("src");
    expect(stripTrailingTab("src")).toBe("src");
  });
});

// A listing is a walk to the filesystem, so the rows are read out of a promise:
// the band asks, and the walk answers when the disk has answered.
describe("the rows a listing hands the band", () => {
  test("a word with no slash in it completes nothing", async () => {
    expect(await pathCompletionRows("alpha", root, root)).toEqual([]);
  });

  test("a directory lists the names it holds, the folders first", async () => {
    expect(
      namesOf(await pathCompletionRows(`${root}/`, root, root)),
    ).toEqual(["held/", "kept/", "alpha.ts", "README.md"]);
  });

  test("a prefix narrows the listing", async () => {
    expect(
      namesOf(await pathCompletionRows(`${root}/al`, root, root)),
    ).toEqual(["alpha.ts"]);
  });

  test("a directory the caret has not reached into is listed beside the others", async () => {
    expect(namesOf(await pathCompletionRows(`${held}/on`, root, root))).toEqual(
      ["one.ts"],
    );
    expect(
      namesOf(await pathCompletionRows(`${root}/al`, root, root)),
    ).toEqual(["alpha.ts"]);
  });

  test("the status line counts what the listing holds", () => {
    expect(pathStatusText("alpha", 0)).toBe(
      "Type a path, then press Tab to complete it",
    );
    expect(pathStatusText("no/such", 0)).toBe("No path matches no/such");
    expect(pathStatusText(`${root}/al`, 1)).toBe(`1 path match ${root}/al`);
    expect(pathStatusText(`${root}/`, 2)).toBe(`2 paths match ${root}/`);
  });
});

describe("applying a completion", () => {
  test("the value takes the place of the whole token under the caret", () => {
    expect(applyCompletion("see src/", "alpha.ts")).toEqual({
      query: "see alpha.ts",
      text: "see alpha.ts ",
      isDirectory: false,
    });
  });

  test("a file closes the line with a space, a directory leaves it open", () => {
    expect(applyCompletion("see ", "alpha.ts").isDirectory).toBe(false);
    expect(applyCompletion("see ", "alpha.ts").text).toBe("see alpha.ts ");
    expect(applyCompletion("see ", "lib/").isDirectory).toBe(true);
    expect(applyCompletion("see ", "lib/").text).toBe("see lib/");
  });

  test("a line with no path in it takes the value at its end", () => {
    expect(applyCompletion("", "alpha.ts")).toEqual({
      query: "alpha.ts",
      text: "alpha.ts ",
      isDirectory: false,
    });
  });
});

describe("the names a folder holds", () => {
  test("a folder counts the names it is not hiding", async () => {
    expect(await directorySummary(`${held}/`, root, root)).toBe(
      "folder · 1 name",
    );
  });

  test("a file has no summary of its own", async () => {
    expect(
      await directorySummary(`${root}/alpha.ts`, root, root),
    ).toBeUndefined();
  });

  test("a path is read against the folder the window stands in", () => {
    expect(completionPathOf("src/lib", root, root)).toBe(join(root, "src/lib"));
    expect(completionPathOf("~/x", root, "/home/x")).toBe("/home/x/x");
  });
});

// The panel asks for a folder's names on every keystroke of a path, and a
// listing is a walk to the filesystem. Between two keystrokes of one name the
// letters change and the folder does not, so the listing is held — these tests
// read that off what the band is handed rather than off the filesystem.
describe("a listing held between two keystrokes", () => {
  test("the keystrokes of one name read the listing they were already given", async () => {
    forgetPathListings();
    const first = namesOf(await pathCompletionRows(`${held}/o`, root, root));
    writeFileSync(join(held, "two.ts"), "");

    // A name arrived in the folder while the caret stood on the same token. The
    // listing held from the first keystroke is what the band is handed again.
    expect(
      namesOf(await pathCompletionRows(`${held}/o`, root, root)),
    ).toEqual(first);
    expect(
      namesOf(await pathCompletionRows(`${held}/t`, root, root)),
    ).toEqual(first);
  });

  test("forgetting the held listings reads the filesystem again", async () => {
    forgetPathListings();
    await pathCompletionRows(`${kept}/o`, root, root);
    writeFileSync(join(kept, "three.ts"), "");

    forgetPathListings();
    expect(
      namesOf(await pathCompletionRows(`${kept}/t`, root, root)),
    ).toEqual(["three.ts"]);
  });

  test("a folder that cannot be listed hands the band nothing", async () => {
    forgetPathListings();
    expect(
      await pathCompletionRows(`${root}/no/such/dir/`, root, root),
    ).toEqual([]);
  });
});