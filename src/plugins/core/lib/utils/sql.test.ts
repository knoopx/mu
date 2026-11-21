import { describe, expect, test } from "bun:test";
import { existsSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { openSqlite, unreachable } from "./sql";

const dir = (): string => mkdtempSync(join(tmpdir(), "mu-sql-"));

const MIGRATIONS = [
  `CREATE TABLE IF NOT EXISTS things (name TEXT PRIMARY KEY, note TEXT NOT NULL);`,
  `CREATE INDEX IF NOT EXISTS things_note ON things(note);`,
];

describe("opening a local database", () => {
  test("a fresh path gets the directories it needs and the schema it asks for", () => {
    const path = join(dir(), "deeper", "things.db");
    const opened = openSqlite(path, MIGRATIONS);

    expect(opened.error).toBe("");
    expect(unreachable(opened)).toBe(false);
    expect(existsSync(path)).toBe(true);
    expect(opened.db?.query("SELECT COUNT(*) AS c FROM things").all()).toEqual([
      { c: 0 },
    ]);
    opened.db?.close();
  });

  test("it is opened so a second window can read while this one writes", () => {
    const opened = openSqlite(join(dir(), "things.db"), MIGRATIONS);
    const db = opened.db;
    if (db === null) throw new Error(opened.error);

    expect(
      (db.query("PRAGMA journal_mode").get() as { journal_mode: string })
        .journal_mode,
    ).toBe("wal");
    expect(
      (db.query("PRAGMA busy_timeout").get() as { timeout: number }).timeout,
    ).toBeGreaterThanOrEqual(1_000);
    db.close();
  });

  test("replaying the migrations over a database that has them changes nothing", () => {
    const path = join(dir(), "things.db");
    const first = openSqlite(path, MIGRATIONS);
    if (first.db === null) throw new Error(first.error);
    first.db.run(
      `INSERT INTO things(name, note) VALUES ('keep', 'a row a user wrote in an older build')`,
    );
    first.db.close();

    const again = openSqlite(path, [...MIGRATIONS, ...MIGRATIONS]);
    if (again.db === null) throw new Error(again.error);
    expect(again.db.query("SELECT name FROM things").all()).toEqual([
      { name: "keep" },
    ]);
    again.db.close();
  });

  test("a column added after the first build ships is replayed without breaking the open", () => {
    const grow = `-- tolerate: duplicate column name
       ALTER TABLE things ADD COLUMN kind TEXT NOT NULL DEFAULT 'plain';`;
    const path = join(dir(), "grows.db");

    const first = openSqlite(path, [...MIGRATIONS, grow]);
    if (first.db === null) throw new Error(first.error);
    first.db.run(
      `INSERT INTO things(name, note, kind) VALUES ('keep', 'note', 'kept')`,
    );
    first.db.close();

    const again = openSqlite(path, [...MIGRATIONS, grow, grow]);
    expect(again.error).toBe("");
    if (again.db === null) throw new Error(again.error);
    const columns = (
      again.db.query(`PRAGMA table_info(things)`).all() as { name: string }[]
    ).map((column) => column.name);
    expect(columns).toContain("kind");
    expect(again.db.query("SELECT kind FROM things").all()).toEqual([
      { kind: "kept" },
    ]);
    again.db.close();
  });

  test("a tolerated statement still stops the open when it fails for a different reason", () => {
    const broken = `-- tolerate: duplicate column name
       ALTER TABLE nothing_here ADD COLUMN kind TEXT;`;

    const opened = openSqlite(join(dir(), "broken.db"), [broken]);
    expect(opened.db).toBeNull();
    expect(opened.error).toContain("no such table");
  });

  test("a path that is not a database answers with the reason, not with an empty store", () => {
    const root = dir();
    const blocked = join(root, "things.db");
    writeFileSync(blocked, "this is not a database", "utf8");

    const opened = openSqlite(join(blocked, "things.db"), MIGRATIONS);
    expect(opened.db).toBeNull();
    expect(unreachable(opened)).toBe(true);
    expect(opened.error).toContain("could not be opened");
    expect(opened.error).toContain(join(blocked, "things.db"));
  });
});
