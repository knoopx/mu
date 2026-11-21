import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { Database, type SQLQueryBindings } from "bun:sqlite";

const BUSY_TIMEOUT_MS = 4_000;

export interface Sqlite {
  db: Database | null;
  path: string;
  error: string;
}

const TOLERANCE = /^-- tolerate: (.+)$/m;

const tolerated = (migration: string, message: string): boolean => {
  const named = TOLERANCE.exec(migration)?.[1]?.trim() ?? "";
  return named !== "" && message.includes(named);
};

export function openSqlite(
  path: string,
  migrations: readonly string[],
  busyTimeoutMs: number = BUSY_TIMEOUT_MS,
): Sqlite {
  try {
    mkdirSync(dirname(path), { recursive: true });
    const db = new Database(path, { create: true });
    db.run(`PRAGMA journal_mode = WAL`);
    db.run(`PRAGMA busy_timeout = ${String(busyTimeoutMs)}`);

    db.run(`PRAGMA foreign_keys = ON`);
    for (const migration of migrations) {
      try {
        db.run(migration);
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        if (!tolerated(migration, message)) throw error;
      }
    }
    return { db, path, error: "" };
  } catch (error) {
    return {
      db: null,
      path,
      error: `${path} could not be opened: ${
        error instanceof Error ? error.message : String(error)
      }`,
    };
  }
}

export const unreachable = (sqlite: Sqlite): boolean => sqlite.db === null;

export type SqlRow = Record<string, unknown>;

export const rowsOf = (
  db: Database,
  sql: string,
  params: SQLQueryBindings[] = [],
): SqlRow[] => db.query(sql).all(...params) as SqlRow[];

export const rowOf = (
  db: Database,
  sql: string,
  params: SQLQueryBindings[] = [],
): SqlRow | null => (db.query(sql).get(...params) as SqlRow | null) ?? null;
