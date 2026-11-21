import { describe, expect, test } from "bun:test";
import { existsSync, mkdtempSync } from "node:fs";
import { join } from "node:path";

import { skillsDbPath, openSkillsDb } from "./db";

const dir = (): string => mkdtempSync(join("/tmp", "mu-skills-db-"));

describe("the skill store's own half of opening", () => {
  test("the file lands in mu's state directory", () => {
    const root = dir();
    expect(skillsDbPath({ XDG_STATE_HOME: root, HOME: root })).toBe(
      join(root, "mu", "skills.db"),
    );
  });

  test("a fresh store carries the table and the index over it", () => {
    const path = join(dir(), "deeper", "skills.db");
    const opened = openSkillsDb(path);

    expect(opened.error).toBe("");
    expect(existsSync(path)).toBe(true);

    const tables = (
      opened.db
        ?.query(
          `SELECT name FROM sqlite_master WHERE name IN ('skills', 'skills_fts') ORDER BY name`,
        )
        .all() as { name: string }[]
    ).map((row) => row.name);
    expect(tables).toEqual(["skills", "skills_fts"]);
    opened.db?.close();
  });

  test("the reason a store cannot be read is carried, not swallowed", () => {
    const opened = openSkillsDb(join(dir(), "skills.db"));
    if (opened.db === null) throw new Error(opened.error);
    opened.db.close();

    const again = openSkillsDb("///not-a-directory/skills.db");
    expect(again.db).toBeNull();
    expect(again.error).toContain("could not be opened");
  });
});
