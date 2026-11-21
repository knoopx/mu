import { describe, expect, test } from "bun:test";
import { existsSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { memoryDbPath, openMemoryDb } from "./db";

const dir = (): string => mkdtempSync(join(tmpdir(), "mu-db-"));

describe("opening the store", () => {
  test("the database lands in mu's state directory", () => {
    const root = dir();
    expect(memoryDbPath({ XDG_STATE_HOME: root, HOME: root })).toBe(
      join(root, "mu", "memory.db"),
    );
  });

  test("a fresh path is created and carries this build's schema", () => {
    const path = join(dir(), "deeper", "memory.db");
    const opened = openMemoryDb(path);

    expect(opened.error).toBe("");
    expect(existsSync(path)).toBe(true);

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
