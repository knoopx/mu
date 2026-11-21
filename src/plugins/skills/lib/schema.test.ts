import type { Database } from "bun:sqlite";
import { describe, expect, test } from "bun:test";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { openSqlite } from "../../core/lib/utils/sql";
import { SKILLS_MIGRATIONS } from "./schema";

const file = (): string =>
  join(mkdtempSync(join(tmpdir(), "mu-skills-")), "skills.db");

const opened = (path: string = file()): Database => {
  const store = openSqlite(path, SKILLS_MIGRATIONS);
  if (store.db === null) throw new Error(store.error);
  return store.db;
};

const INSERT = `
  INSERT INTO skills(
    name, description, body, reason, session_id, version, created_at, updated_at
  ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`;

const page = (name: string, body: string): (string | number | null)[] => [
  name,
  "what it is for",
  body,
  "why it is kept",
  "sess-1",
  1,
  1,
  1,
];

const REVISION = `
  INSERT INTO skill_revisions (
    name, version, action, snapshot_json, write_reason, session_id, created_at
  ) VALUES (?, ?, ?, ?, ?, ?, ?)`;

const revisionRow = (
  name: string,
  version: number,
  action: string,
): (string | number)[] => [
  name,
  version,
  action,
  JSON.stringify({
    description: "what it is for",
    body: `the page at v${String(version)}`,
    reason: "why it is kept",
    related: [],
  }),
  "worked it out once",
  "sess-1",
  version,
];

const namesMatching = (db: Database, match: string): string[] =>
  (
    db
      .query(`SELECT page FROM skills_fts WHERE skills_fts MATCH ?`)
      .all(match) as {
      page: string;
    }[]
  ).map((row) => row.page);

describe("the skill store's schema", () => {
  test("replaying the migrations over a live database keeps its rows and its shape", () => {
    const path = file();
    const db = opened(path);
    db.run(
      INSERT,
      page(
        "release-day",
        "Tag, then `ops release`. Do not rebase after tagging.",
      ),
    );
    db.close();

    const again = opened(path);
    expect(
      (
        again.query("SELECT name, reason FROM skills").all() as {
          name: string;
        }[]
      ).map((row) => row.name),
    ).toEqual(["release-day"]);

    again.run(REVISION, revisionRow("release-day", 1, "write"));
    expect(
      (
        again
          .query(
            "SELECT version, action FROM skill_revisions WHERE name = 'release-day'",
          )
          .all() as { version: number }[]
      ).map((row) => row.version),
    ).toEqual([1]);
    again.close();
  });

  test("a page's past outlives its row, and one name has one row per version", () => {
    const db = opened(file());
    db.run(INSERT, page("release-day", "Tag, then `ops release`."));
    db.run(REVISION, revisionRow("release-day", 1, "write"));
    db.run(REVISION, revisionRow("release-day", 2, "replace"));

    db.run(`DELETE FROM skills WHERE name = 'release-day'`);
    expect(
      (
        db
          .query(
            `SELECT version, action FROM skill_revisions
              WHERE name = 'release-day' ORDER BY version DESC`,
          )
          .all() as { version: number }[]
      ).map((row) => row.version),
    ).toEqual([2, 1]);

    expect(() =>
      db.run(REVISION, revisionRow("release-day", 2, "replace")),
    ).toThrow(/UNIQUE constraint/);

    expect(() =>
      db.run(REVISION, revisionRow("release-day", 3, "rename")),
    ).toThrow(/CHECK constraint/);
    db.close();
  });

  test("the triggers keep the index in step through a write, an edit and a delete", () => {
    const db = opened(file());

    db.run(
      INSERT,
      page(
        "cold-start",
        "Restart the socket before the service; the reverse deadlocks.",
      ),
    );
    expect(namesMatching(db, '"deadlocks"')).toEqual(["cold-start"]);

    db.run(
      `UPDATE skills SET body = 'Restart the socket first.' WHERE name = 'cold-start'`,
    );
    expect(namesMatching(db, '"deadlocks"')).toEqual([]);
    expect(namesMatching(db, '"socket"')).toEqual(["cold-start"]);

    db.run(`DELETE FROM skills WHERE name = 'cold-start'`);
    expect(namesMatching(db, '"socket"')).toEqual([]);
    db.close();
  });

  test("one name is one page, and a version below one is not a version", () => {
    const db = opened(file());

    expect(() => db.run(INSERT, page("x", "a body"))).not.toThrow();
    expect(() =>
      db.run(INSERT, [
        "x",
        "another line",
        "another body",
        "another reason",
        null,
        2,
        1,
        1,
      ]),
    ).toThrow(/UNIQUE constraint/);
    expect(() =>
      db.run(INSERT, ["y", "a line", "a body", "a reason", null, 0, 1, 1]),
    ).toThrow(/CHECK constraint/);

    db.close();
  });
});
