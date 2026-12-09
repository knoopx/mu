import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { DatabaseSync } from "node:sqlite";

const BUSY_TIMEOUT_MS = 4_000;

/** A bound value. */
export type SqlParam = string | number | bigint | Uint8Array | null;

/** What a changing statement reports back. */
export interface SqlChange {
  changes: number;
}

/** The shape of a statement this app runs: rows back, or nothing. */
export interface SqlStatement {
  get: (...params: SqlParam[]) => unknown;
  all: (...params: SqlParam[]) => unknown[];
  run: (...params: SqlParam[]) => SqlChange;
}

/** The database handle every reader and writer in this app is handed. It is
 * the app shape, so no plugin names a runtime database API, and it stands the
 * same under the app and under the test runner.
 */
export interface SqliteDatabase {
  run: (sql: string, params?: readonly SqlParam[]) => SqlChange;
  query: (sql: string) => SqlStatement;
  /** A group of writes that either all land or none of them do. */
  transaction: (body: () => void) => () => void;
  close: () => void;
}

export interface Sqlite {
  db: SqliteDatabase | null;
  path: string;
  error: string;
}

/** The words a statement is named by when it refuses. */
const statementWords = (sql: string): string => {
  const one = sql.replace(/\s+/g, " ").trim();
  return one.length <= 72 ? one : `${one.slice(0, 71)}…`;
};

/** The reason something refused, on one line. */
const reasonOf = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);

/** The folder a database file wants, made ready before the file is opened. */
export function ensureFolder(path: string): void {
  mkdirSync(dirname(path), { recursive: true });
}

function handleOf(db: DatabaseSync): SqliteDatabase {
  return {
    run: (sql, params = []) => {
      // A bound statement is always a single statement. An unbound one may be
      // a whole schema: a prepared statement takes only the first statement of
      // a multi-statement string and refuses nothing, so the exec path is the
      // one that runs all of it.
      if (params.length > 0) return changeOf(db.prepare(sql).run(...params));
      db.exec(sql);
      return { changes: 0 };
    },    query: (sql) => {
      const statement = db.prepare(sql);
      return {
        get: (...params) => statement.get(...params),
        all: (...params) => statement.all(...params),
        run: (...params) => changeOf(statement.run(...params)),
      };
    },
    transaction: (body) => () => {
      db.exec("BEGIN");
      try {
        body();
        db.exec("COMMIT");
      } catch (error) {
        try {
          db.exec("ROLLBACK");
        } catch {}
        throw error;
      }
    },
    close: () => db.close(),
  };
}

function changeOf(result: { changes: number | bigint }): SqlChange {
  return { changes: Number(result.changes) };
}

/** True when a database holds no tables yet, which is how a new one looks. */
function holdsNothing(db: SqliteDatabase): boolean {
  const row = db
    .query("SELECT COUNT(*) AS n FROM sqlite_master WHERE type = ?")
    .get("table") as { n: number } | null;
  return (row?.n ?? 0) === 0;
}

/** The schema, run once over a database that holds nothing. A statement that
 * refuses stops the open and names itself: a schema that cannot be built is a
 * broken file, not a store to guess about.
 */
function buildSchema(db: SqliteDatabase, schema: readonly string[]): void {
  for (const statement of schema) {
    try {
      db.run(statement);
    } catch (error) {
      throw new Error(
        `the schema statement [${statementWords(statement)}] refused: ${reasonOf(error)}`,
      );
    }
  }
}

/** Opens a database and hands back its handle.
 *
 * The schema is asked for once, over a database that holds no tables. A
 * database that already holds tables is opened and left exactly as it is:
 * this app reads rows and writes rows, and it never adds a column, renames a
 * table or replays a statement against a store the person already has. The
 * shape of a live database is theirs to change at the sqlite prompt, and a
 * store whose shape no longer matches the code says so at its first read.
 */
export function openSqlite(
  path: string,
  schema: readonly string[],
  busyTimeoutMs: number = BUSY_TIMEOUT_MS,
): Sqlite {
  let opened: DatabaseSync | undefined;
  try {
    if (path !== ":memory:") ensureFolder(path);
    opened = new DatabaseSync(path);
    const held = handleOf(opened);
    held.run(`PRAGMA journal_mode = WAL`);
    held.run(`PRAGMA busy_timeout = ${String(busyTimeoutMs)}`);
    held.run(`PRAGMA foreign_keys = ON`);
    if (holdsNothing(held)) buildSchema(held, schema);
    return { db: held, path, error: "" };
  } catch (error) {
    // A handle a failed open leaves behind is a locked file and a WAL nobody
    // checkpoints, so the failed open closes it before it answers.
    try {
      opened?.close();
    } catch {}
    return {
      db: null,
      path,
      error: `${path} could not be opened: ${reasonOf(error)}`,
    };
  }
}

export const unreachable = (sqlite: Sqlite): boolean => sqlite.db === null;

export type SqlRow = Record<string, unknown>;

export const rowsOf = (
  db: SqliteDatabase,
  sql: string,
  params: readonly SqlParam[] = [],
): SqlRow[] => db.query(sql).all(...params) as SqlRow[];

export const rowOf = (
  db: SqliteDatabase,
  sql: string,
  params: readonly SqlParam[] = [],
): SqlRow | null => (db.query(sql).get(...params) as SqlRow | null) ?? null;
