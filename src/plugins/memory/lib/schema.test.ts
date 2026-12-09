import {
  memoryDatabase,
  releaseMemoryDatabase,
} from "../../../../test/disk";
import { afterEach, describe, expect, test } from "vitest";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Database } from "bun:sqlite";

import { MEMORY_COLUMNS, MEMORY_SCHEMA } from "./schema";

// The sqlite engine is native and reads the machine's disk, so the database
// stands on the machine's temp disk; it is taken away after every test, so
// each one starts with rows nobody wrote.
afterEach(() => releaseMemoryDatabase("mu-schema-memory"));

const figures = (db: Database) => ({
  rows: (db.query("SELECT COUNT(*) AS c FROM memories").get() as { c: number })
    .c,
  history: (
    db.query("SELECT COUNT(*) AS c FROM memory_history").get() as { c: number }
  ).c,
  slug: ftsHits(db, "rotate"),
});

const ftsHits = (db: Database, term: string): number =>
  (
    db
      .query(
        `SELECT COUNT(*) AS c FROM memories_fts f
         JOIN memories m ON m.name = f.memory_name WHERE memories_fts MATCH ?`,
      )
      .get(`"${term}"`) as { c: number }
  ).c;

const fresh = (): Database => {
  const db = new Database(
    memoryDatabase("mu-schema-memory"),
  );
  for (const statement of MEMORY_SCHEMA) db.run(statement);
  return db;
};

const insert = (
  db: Database,
  name: string,
  summary: string,
  scope: "global" | "project" = "global",
  projectId: string | null = null,
) =>
  db.run(
    `INSERT INTO memories (name, scope, project_id, summary, details, kind,
       tags_json, importance, session_id, write_reason, version, created_at,
       updated_at)
     VALUES (?, ?, ?, ?, ?, 'fact', '["ops"]', 50, 'sess-1', 'test',
       1, 1, 1)`,
    [name, scope, projectId, summary, "the body"],
  );

const FIRST_VERSION = `INSERT INTO memory_history (memory_name, version, action, snapshot_json, write_reason, created_at)
   VALUES ('key-rotation', 1, 'create', '{}', 'test', 1)`;

describe("the schema", () => {
  test("building the list again over a database that has the tables changes nothing", () => {
    const db = fresh();
    insert(db, "key-rotation", "rotate the deploy keys");
    db.run(
      `INSERT INTO memory_history (memory_name, version, action, snapshot_json, write_reason, created_at)
       VALUES ('key-rotation', 1, 'create', '{"summary":"rotate the deploy keys"}', 'test', 1)`,
    );

    const before = figures(db);
    for (const statement of MEMORY_SCHEMA) db.run(statement);
    expect(figures(db)).toEqual(before);

    db.close();
  });

  test("the column list the store selects by is the columns the table has", () => {
    const db = fresh();
    const rows = db
      .query(`SELECT ${MEMORY_COLUMNS} FROM memories m LIMIT 1`)
      .all();
    expect(rows).toEqual([]);
    insert(db, "deploy-keys", "a row");
    const one = db
      .query(`SELECT ${MEMORY_COLUMNS} FROM memories m WHERE m.name = ?`)
      .get("deploy-keys") as Record<string, unknown>;
    expect(one.tags_json).toBe('["ops"]');
    expect(one.attributes_json).toBe("[]");
    expect(one.links_json).toBe("[]");
    expect(one.access_count).toBe(0);

    db.close();
  });
});

describe("the index and the constraints", () => {
  test("the full-text index holds the labelled facts beside the record", () => {
    const db = fresh();
    db.run(
      `INSERT INTO memories (name, scope, project_id, summary, details, kind,
         tags_json, attributes_json, importance, session_id, write_reason, version,
         created_at, updated_at)
       VALUES ('ada', 'global', NULL, 'owns the billing service', 'body',
         'person', '["billing"]', '[{"label":"email","value":"ada@example.com"}]', 50,
         'sess-1', 'test', 1, 1, 1)`,
    );

    expect(ftsHits(db, "billing")).toBe(1);

    expect(ftsHits(db, "email")).toBe(1);
    expect(figures(db).rows).toBe(1);

    insert(db, "deploy-keys", "rotate the deploy keys");
    db.run(
      `UPDATE memories SET attributes_json = '[{"label":"slack","value":"@ada"}]' WHERE name = 'deploy-keys'`,
    );
    expect(ftsHits(db, "slack")).toBe(1);

    db.close();
  });

  test("the triggers keep the full-text index in step with the rows", () => {
    const db = fresh();
    insert(db, "deploy-keys", "rotate the deploy keys");

    expect(ftsHits(db, "rotate")).toBe(1);

    db.run(
      `UPDATE memories SET summary = 'turn the wheels monthly' WHERE name = 'deploy-keys'`,
    );
    expect(ftsHits(db, "wheels")).toBe(1);
    expect(ftsHits(db, "rotate")).toBe(0);

    db.run(`DELETE FROM memories WHERE name = 'deploy-keys'`);
    expect(ftsHits(db, "wheels")).toBe(0);

    db.close();
  });

  test("a name is one record's, and a deleted one frees the name for a later record", () => {
    const db = fresh();
    insert(db, "key-rotation", "first");

    expect(() => insert(db, "key-rotation", "second")).toThrow(
      /UNIQUE constraint failed/,
    );

    db.run(`DELETE FROM memories WHERE name = 'key-rotation'`);
    insert(db, "key-rotation", "second");
    expect(
      (db.query("SELECT COUNT(*) AS c FROM memories").get() as { c: number }).c,
    ).toBe(1);

    db.close();
  });

  test("the same name is taken in another scope and another project too", () => {
    const db = fresh();
    insert(db, "key-rotation", "the user's own");
    expect(() =>
      insert(db, "key-rotation", "this project's", "project", "/work/shop"),
    ).toThrow(/UNIQUE constraint failed/);

    db.close();
  });

  test("a scope cannot claim a project it does not have", () => {
    const db = fresh();
    expect(() =>
      db.run(
        `INSERT INTO memories (name, scope, project_id, summary, details, kind,
          tags_json, importance, session_id, write_reason, version, created_at, updated_at)
         VALUES ('x', 'project', NULL, 'x', 'x', 'fact', '[]', 50,
          'sess-1', 'test', 1, 1, 1)`,
      ),
    ).toThrow(/CHECK constraint failed/);

    db.close();
  });

  test("one version per name, so a double write is an error rather than a hole in the past", () => {
    const db = fresh();
    insert(db, "key-rotation", "first");
    db.run(FIRST_VERSION);
    expect(() => db.run(FIRST_VERSION)).toThrow(/UNIQUE constraint failed/);

    db.close();
  });

  test("a forgotten record's history outlives its row, so the name can be read back", () => {
    const db = fresh();
    insert(db, "key-rotation", "first");
    db.run(
      `INSERT INTO memory_history (memory_name, version, action, snapshot_json, write_reason, created_at)
       VALUES ('key-rotation', 1, 'create', '{}', 'test', 1),
              ('key-rotation', 2, 'forget', '{}', 'wrong box entirely', 2)`,
    );
    db.run(`DELETE FROM memories WHERE name = 'key-rotation'`);

    expect(
      (
        db
          .query(
            `SELECT COUNT(*) AS c FROM memory_history WHERE memory_name = 'key-rotation'`,
          )
          .get() as { c: number }
      ).c,
    ).toBe(2);

    db.close();
  });
});
