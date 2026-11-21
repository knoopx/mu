import { fakeDisk, memoryDatabase } from "../../../../test/disk";
import { describe, expect, test } from "vitest";
import { join } from "node:path";

import { memoryDbPath, openMemoryDb } from "./db";

const dir = (): string => fakeDisk.folder("mu-db");

describe("opening the store", () => {
  test("the database lands in mu's state directory", () => {
    const root = dir();
    expect(memoryDbPath({ XDG_STATE_HOME: root, HOME: root })).toBe(
      join(root, "mu", "memory.db"),
    );
  });

  test("a fresh database carries this build's schema", () => {
    const opened = openMemoryDb(memoryDatabase("memory-schema"));

    expect(opened.error).toBe("");

    expect(
      (
        opened.db?.query("PRAGMA table_info(memories)").all() as {
          name: string;
        }[]
      ).map((column) => column.name),
    ).toContain("attributes_json");
    opened.db?.close();
  });
});
