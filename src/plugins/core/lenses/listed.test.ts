import { describe, expect, test } from "bun:test";

import { callPhaseOf } from "../lib/lenses/call";
import { EMPTY_SHAPE } from "../lib/lenses/command";
import { listingRule } from "./listed";
import { MAX_LENS_ROWS } from "../lib/lenses/budgets";
import type { FileTreeEntry } from "../components/FileTreeRows";
import type { CallShape } from "../lib/lenses/types";

const call = (
  args: Record<string, unknown>,
  over: Partial<Omit<CallShape, "args" | "phase">> = {},
): CallShape => {
  const base: Omit<CallShape, "phase"> = {
    tool: "ls",
    status: "ok",
    args,
    path: typeof args.path === "string" ? args.path : "",
    command: "",
    shape: EMPTY_SHAPE,
    output: "",
    details: undefined,
    ...over,
  };
  return { ...base, phase: callPhaseOf(base) };
};

const entriesOf = (call: CallShape): FileTreeEntry[] => {
  const read = listingRule.read(call);
  const block = read?.blocks.find((part) => part.kind === "tree");
  if (block?.kind !== "tree")
    throw new Error("expected a block of folder entries");
  return [...block.entries];
};

const FOLDER = [
  "README.md",
  "components/",
  "constants.ts",
  "lib/",
  "plugin.tsx",
  "types.ts",
].join("\n");

const MATCHES = [
  "lib/command.test.ts",
  "lib/engine.test.ts",
  "lib/rules.test.ts",
].join("\n");

describe("the entries of a listing call", () => {
  test("a listing and a file search are this rule's, and a command's `ls` is not", () => {
    expect(listingRule.match(call({ path: "src" }))).toBe(1);
    expect(listingRule.match(call({ pattern: "*.ts" }, { tool: "find" }))).toBe(
      1,
    );

    expect(listingRule.match(call({ path: "src" }, { tool: "bash" }))).toBe(0);
  });

  test("a `/` is the mark an entry wears, not the last character of a name", () => {
    const shape = call({ path: "src/plugins/lenses" }, { output: FOLDER });

    const entries = entriesOf(shape);
    expect(entries.map((entry) => entry.name)).toEqual([
      "README.md",
      "components",
      "constants.ts",
      "lib",
      "plugin.tsx",
      "types.ts",
    ]);
    expect(entries[1]?.type).toBe("dir");
    expect(entries[2]?.type).toBe("file");
    expect(searchRulePreview(shape)).toBe(
      "src/plugins/lenses \u00b7 6 entries \u00b7 2 dirs",
    );
  });

  test("an entry stands in the folder the call was pointed at, not nowhere", () => {
    const shape = call({ path: "src/plugins/lenses" }, { output: FOLDER });

    const entries = entriesOf(shape);
    expect(entries[0]?.path).toBe("src/plugins/lenses/README.md");

    expect(entries[1]?.path).toBe("");
  });

  test("of the window's own folder: the printed name already stands where it stands", () => {
    const shape = call({}, { output: FOLDER });

    expect(entriesOf(shape)[0]?.path).toBe("README.md");

    expect(searchRulePreview(shape)).toBe(
      "(cwd) \u00b7 6 entries \u00b7 2 dirs",
    );
  });

  test("a file search names its pattern on the header and its matches under the folder", () => {
    const shape = call(
      { pattern: "**/*.test.ts", path: "src/plugins/lenses" },
      { tool: "find", output: MATCHES },
    );

    expect(searchRulePreview(shape)).toBe(
      "**/*.test.ts \u00b7 in src/plugins/lenses \u00b7 3 files",
    );
    const entries = entriesOf(shape);
    expect(entries[0]?.name).toBe("lib/command.test.ts");
    expect(entries[1]?.path).toBe("src/plugins/lenses/lib/engine.test.ts");
  });

  test("a search that found nothing, and a folder that holds nothing, are figures", () => {
    const none = call(
      { pattern: "**/*.gone" },
      { tool: "find", output: "No files found matching pattern" },
    );
    expect(listingRule.read(none)).toEqual({ statement: "", blocks: [] });
    expect(searchRulePreview(none)).toBe("**/*.gone \u00b7 no matches");

    const empty = call({ path: "src/empty" }, { output: "(empty directory)" });
    expect(listingRule.read(empty)).toEqual({ statement: "", blocks: [] });
    expect(searchRulePreview(empty)).toBe("src/empty \u00b7 empty");
  });

  test("a call still running states what it was asked for and waits", () => {
    const listing = call(
      { path: "src" },
      { status: "running", output: "README.md\ncomponents/" },
    );
    expect(listingRule.read(listing)).toEqual({ statement: "", blocks: [] });

    expect(searchRulePreview(listing)).toBe("src");
    expect(searchRulePreview(listing)).not.toContain("listing");

    const search = call(
      { pattern: "*.ts" },
      { tool: "find", status: "running", output: "a.ts" },
    );
    expect(searchRulePreview(search)).toBe("*.ts");
    expect(searchRulePreview(search)).not.toContain("searching");
  });

  test("the plate holds the row budget, and the header states no figure for what it left off", () => {
    const many = Array.from(
      { length: MAX_LENS_ROWS + 6 },
      (_, i) => `file-${String(i + 1)}.ts`,
    ).join("\n");
    const shape = call({ path: "big" }, { output: many });

    expect(entriesOf(shape)).toHaveLength(MAX_LENS_ROWS);

    expect(searchRulePreview(shape)).toBe(
      `big \u00b7 ${String(MAX_LENS_ROWS + 6)} entries`,
    );
  });

  test("a cut the tool itself made is stated once, on the header, and not printed again", () => {
    const shape = call(
      { path: "src", limit: 2 },
      {
        output:
          "README.md\ncomponents/\n\n[2 entries limit reached. Use limit=4 for more]",
        details: { entryLimitReached: 2 },
      },
    );

    expect(searchRulePreview(shape)).toBe(
      "src \u00b7 2 entries \u00b7 1 dir \u00b7 limit reached",
    );
    expect(listingRule.read(shape)?.blocks.map((block) => block.kind)).toEqual([
      "tree",
    ]);
  });

  test("a call that stopped prints its reason, the way a stopped read does", () => {
    const shape = call(
      { path: "notes.txt" },
      { status: "error", output: "Not a directory: /home/knoopx/notes.txt" },
    );

    expect(listingRule.read(shape)?.blocks).toEqual([
      { kind: "print", text: "Not a directory: /home/knoopx/notes.txt" },
    ]);
    expect(searchRulePreview(shape)).toBe("notes.txt \u00b7 failed");
  });

  test("a folder outside the window's own lists names the log cannot open", () => {
    const shape = call({ path: "/tmp/elsewhere" }, { output: FOLDER });

    expect(searchRulePreview(shape)).toBe(
      "/tmp/elsewhere \u00b7 6 entries \u00b7 2 dirs",
    );
    expect(entriesOf(shape)[0]?.path).toBe("");
    expect(entriesOf(shape)[0]?.name).toBe("README.md");
  });
});

const searchRulePreview = (shape: CallShape): string =>
  listingRule.preview?.(shape) ?? "";
