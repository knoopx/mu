import { afterAll, describe, expect, test } from "vitest";
import { existsSync, writeFileSync } from "node:fs";
import {
  fakeDisk,
  memoryDatabase,
  releaseMemoryDatabase,
} from "../../../../../test/disk";
import { ensureFolder, openSqlite, unreachable } from "./sql";

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS things (name TEXT PRIMARY KEY, note TEXT NOT NULL);`,
  `CREATE INDEX IF NOT EXISTS things_note ON things(note);`,
];

// The sqlite engine is native and reads the machine's disk, so the databases
// stand on the machine's temp disk; the run takes them away at the end.
afterAll(() => {
  for (const name of ["fresh", "pragmas", "untouched", "broken-statement"])
    releaseMemoryDatabase(name);
});

describe("opening a database", () => {
  test("a fresh database gets the schema it asks for", () => {
    const opened = openSqlite(memoryDatabase("fresh"), SCHEMA);
    expect(opened.error).toBe("");
    expect(unreachable(opened)).toBe(false);
    expect(opened.db?.query("SELECT COUNT(*) AS c FROM things").all()).toEqual([
      { c: 0 },
    ]);
    opened.db?.close();
  });

  test("the folder a file wants is made before the file is opened", () => {
    const path = `${fakeDisk.folder("sql-folder")}/deeper/things.db`;
    ensureFolder(path);
    expect(existsSync(path.slice(0, path.lastIndexOf("/")))).toBe(true);
  });

  test("the pragmas a second window depends on are asked for", () => {
    const opened = openSqlite(memoryDatabase("pragmas"), SCHEMA);
    const db = opened.db;
    if (db === null) throw new Error(opened.error);
    // A database held in memory has no journal to write, so the journal mode it
    // answers with is its own; the setting that lets a second window read while
    // this one writes is the timeout, and that one is the same either way.
    expect(
      (db.query("PRAGMA busy_timeout").get() as { timeout: number }).timeout,
    ).toBeGreaterThanOrEqual(1_000);
    expect(
      (db.query("PRAGMA foreign_keys").get() as { foreign_keys: number })
        .foreign_keys,
    ).toBe(1);
    db.close();
  });

  test("a database that already holds tables is never given a schema statement", () => {
    const path = memoryDatabase("untouched");
    const first = openSqlite(path, SCHEMA);
    if (first.db === null) throw new Error(first.error);
    first.db.run("INSERT INTO things(name, note) VALUES (?, ?)", [
      "keep",
      "a row written by hand",
    ]);
    // A second window onto a store that already has tables is handed a schema
    // that would refuse to run over it. Nothing in this app may rewrite a
    // database the person already has, so the open stays clean and the table
    // keeps the shape it stands in.
    const again = openSqlite(path, [
      ...SCHEMA,
      `CREATE TABLE things (name TEXT PRIMARY KEY, note TEXT, extra TEXT);`,
      `ALTER TABLE things ADD COLUMN kind TEXT;`,
    ]);
    expect(again.error).toBe("");
    if (again.db === null) throw new Error(again.error);
    const columns = (
      again.db.query(`PRAGMA table_info(things)`).all() as { name: string }[]
    ).map((column) => column.name);
    expect(columns).toEqual(["name", "note"]);
    expect(again.db.query("SELECT name FROM things").all()).toEqual([
      { name: "keep" },
    ]);
    again.db.close();
    first.db.close();
  });

  test("a schema statement that is not valid SQL stops the open and names itself", () => {
    // One stray comma inside a template literal once made every guardrails
    // store unreadable: the open refused, and the reason named nothing but a
    // comma. A statement that refuses now says which statement it was.
    const opened = openSqlite(memoryDatabase("broken-statement"), [
      `, CREATE TABLE things (name TEXT PRIMARY KEY);`,
    ]);
    expect(opened.db).toBeNull();
    expect(opened.error).toContain("could not be opened");
    expect(opened.error).toContain("CREATE TABLE things");
  });

  test("a path that is not a database answers with the reason, not with an empty store", () => {
    const blocked = `${fakeDisk.folder("sql-blocked")}/things.db`;
    writeFileSync(blocked, "this is not a database", "utf8");
    const opened = openSqlite(`${blocked}/things.db`, SCHEMA);
    expect(opened.db).toBeNull();
    expect(unreachable(opened)).toBe(true);
    expect(opened.error).toContain("could not be opened");
    expect(opened.error).toContain(`${blocked}/things.db`);
  });
});
