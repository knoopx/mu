// Every built-in this plugin ships, stated whole.
//
// `help commands` reads a command's family, kind and words off the command itself.
// They used to live in a second table keyed by name beside the bodies, and a name
// missing from that table answered `help` with an empty family and no parameters —
// `sort-by` sat that way, unnoticed. These are the promises that make that shape
// impossible: every shipped command states a family, a kind and a line, its
// parameters are stated whole, and no two commands share a name.
import { describe, expect, test } from "vitest";

import { FORMAT_COMMANDS } from "./formats";
import { fileCommands, type FileGate } from "./files";
import { helpCommand } from "./help";
import { COLUMN_COMMANDS } from "./columns";
import { CONVERSION_COMMANDS } from "./conversions";
import { MATH_COMMANDS, ROW_MATH_COMMANDS } from "./math";
import { COMBINE_COMMANDS, ROW_COMMANDS } from "./rows";
import { createCommandSet } from "./set";
import { CORE_COMMANDS } from "./core";
import { FILTER_COMMANDS } from "./filters";
import { SET_COMMANDS } from "./sets";
import { SHAPING_COMMANDS, WALK_COMMANDS } from "./shaping";
import { PATH_COMMANDS } from "./paths";
import { STRING_COMMANDS, TEXT_COMMANDS } from "./strings";
import { NuError, type NuCommand } from "./api";
import { MAX_LIST_ROWS, MAX_OPEN_BYTES } from "../constants";

/** A machine that answers nothing: the file commands are being read, not run. */
const quietGate: FileGate = {
  read: async () => ({
    path: "",
    text: "",
    bytes: 0,
    error: "this test's machine holds no files",
  }),
  write: async () => ({
    path: "",
    bytes: 0,
    error: "this test's machine writes nothing",
  }),
  listing: () => ({
    path: "",
    entries: [],
    error: "this test's machine has no folders",
  }),
  holds: () => false,
};

const SHIPPED: readonly NuCommand[] = [
  ...SHAPING_COMMANDS,
  ...WALK_COMMANDS,
  ...ROW_COMMANDS,
  ...COMBINE_COMMANDS,
  ...STRING_COMMANDS,
  ...TEXT_COMMANDS,
  ...MATH_COMMANDS,
  ...ROW_MATH_COMMANDS,
  ...CONVERSION_COMMANDS,
  ...FORMAT_COMMANDS,
  ...PATH_COMMANDS,
  ...COLUMN_COMMANDS,
  ...SET_COMMANDS,
  ...FILTER_COMMANDS,
  ...CORE_COMMANDS,
  ...fileCommands(quietGate, MAX_OPEN_BYTES, MAX_LIST_ROWS),
  helpCommand,
];

/** The families a built-in may state — Nushell's words, in a type, spelled here. */
const FAMILIES = [
  "filters",
  "strings",
  "math",
  "formats",
  "filesystem",
  "path",
  "conversions",
  "core",
  "debug",
];

describe("the built-ins this plugin ships", () => {
  test("every one states a family, a kind and a line", () => {
    for (const command of SHIPPED) {
      expect(FAMILIES, `${command.name} states ${command.category}`).toContain(
        command.category,
      );
      expect(command.kind, `${command.name} states no kind`).toBe("built-in");
      expect(command.summary, `${command.name} states no line`).toBeTruthy();
      expect(command.summary).not.toContain("\n");
    }
  });

  test("every parameter a command states is stated whole", () => {
    for (const command of SHIPPED)
      for (const param of command.params ?? []) {
        expect(
          param.name,
          `${command.name} has a nameless parameter`,
        ).toBeTruthy();
        expect(
          param.type,
          `${command.name} ${param.name} has no type`,
        ).toBeTruthy();
        expect(
          param.description,
          `${command.name} ${param.name} has no description`,
        ).toBeTruthy();
      }
  });

  test("no two commands share a name", () => {
    const names = SHIPPED.map((command) => command.name);
    expect(new Set(names).size).toBe(names.length);
  });

  test("a command arriving with no name is refused, not filed under a blank", () => {
    const set = createCommandSet();
    expect(() =>
      set.add({ name: "   ", summary: "no name", run: () => null }),
    ).toThrow(NuError);
  });

  test("the shape that slipped before is impossible now", () => {
    // `sort-by` is the one that taught this file why it exists: its body shipped and
    // its family and words did not, so `help sort-by` answered two empty columns.
    const sortBy = SHIPPED.find((command) => command.name === "sort-by");
    expect(sortBy?.category).toBe("filters");
    expect(sortBy?.params?.map((param) => param.name)).toContain("column");
  });
});
