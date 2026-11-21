import { afterEach, describe, expect, test } from "bun:test";

import {
  TOOLSET_INDEX_OPEN_ITEM,
  TOOLSET_LIST_ITEM,
  TOOLSET_ONE_GROUP_ITEM,
  TOOLSET_RUN,
} from "../../../../test/fixtures/toolsets";
import { releaseAll } from "../../../../test/harness";
import {
  inkLeftOfColumn,
  logRow,
  logScene,
  platesAround,
} from "../../../../test/stage/log";

afterEach(releaseAll);

const VCS_TOOLS = "vcs-log, vcs-file-diff";
const VCS_SIZE = "2.8k tok";
const MEMORY_SIZE = "340 tok";

describe("the index read back", () => {
  test("every group stands as a row, with its count and its size beside it", async () => {
    const screen = await logRow(TOOLSET_LIST_ITEM);

    expect(screen.countOf("memory")).toBe(1);
    expect(screen.countOf("vcs")).toBe(1);

    expect(screen.countOf(MEMORY_SIZE)).toBe(1);
    expect(screen.countOf(VCS_SIZE)).toBe(1);

    expect(screen.ink("15 toolsets").text).toBe("15 toolsets · 0 loaded");
  });

  test("an open group is counted on the header, not plated beside its name", async () => {
    const screen = await logRow(TOOLSET_INDEX_OPEN_ITEM);

    expect(screen.ink("loaded").text).toBe("15 toolsets · 1 loaded");
    expect(screen.countOf("memory")).toBe(1);
    expect(screen.countOf("vcs")).toBe(1);
  });

  test("no row states a state word for a group nobody has opened", async () => {
    const screen = await logRow(TOOLSET_LIST_ITEM);

    expect(screen.says("deferred")).toBe(false);
    expect(screen.says("partial")).toBe(false);
  });

  test("the two reads of one build keep their own figures", async () => {
    const screen = await logScene({ items: TOOLSET_RUN });

    expect(screen.mentions("15 toolsets · 0 loaded")).toBe(1);
    expect(screen.mentions("15 toolsets · 1 loaded")).toBe(1);
    expect(screen.says("work the jj working copy")).toBe(true);
  });
});

describe("a build with one group read back", () => {
  test("the header names the group, and the plate names its tools", async () => {
    const screen = await logRow(TOOLSET_ONE_GROUP_ITEM);

    expect(screen.ink("1 toolset").text).toBe("1 toolset · 0 loaded");
    expect(screen.countOf("vcs")).toBe(0);

    expect(screen.says(VCS_TOOLS)).toBe(true);
    expect(platesAround(screen, VCS_TOOLS)).toHaveLength(1);
    expect(inkLeftOfColumn(screen)).toHaveLength(0);
  });
});
