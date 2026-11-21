import { existsSync, readdirSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

import {
  EPOCH_UNIX_MIN_SEC,
  EPOCH_WINDOW_SEC,
  SQLITE_BINARY,
  SQLITE_TIMEOUT_MS,
  WINDOWS_EPOCH_OFFSET_SEC,
} from "../constants";
import type { BookmarkRecord, HistoryRecord } from "../types";
import { runCommand } from "./cli";

export interface PlacesDb {
  path: string;
  error: string;
}

export const dbUriOf = (path: string): string =>
  `file:${path}?mode=ro&immutable=1`;

const databasesIn = (root: string): { path: string; modified: number }[] => {
  let profiles: string[] = [];
  try {
    profiles = readdirSync(root);
  } catch {
    return [];
  }
  const found: { path: string; modified: number }[] = [];
  for (const profile of profiles) {
    const path = join(root, profile, "places.sqlite");
    if (!existsSync(path)) continue;
    let modified = 0;
    try {
      modified = statSync(path).mtimeMs;
    } catch {}
    found.push({ path, modified });
  }
  return found.sort((left, right) => right.modified - left.modified);
};

/** The newest profile `places.sqlite` under the Firefox folder, as the scripts pick it. */
export function findPlacesDb(home: string = homedir()): PlacesDb {
  const found = databasesIn(join(home, ".mozilla", "firefox"));
  if (found.length === 0)
    return {
      path: "",
      error:
        "no Firefox profile database found — mu looks for ~/.mozilla/firefox/*/places.sqlite",
    };
  return { path: (found[0] as { path: string }).path, error: "" };
}

export function profilePlacesDb(
  profile: string,
  home: string = homedir(),
): PlacesDb {
  const asked = profile.trim();
  if (asked === "") return findPlacesDb(home);
  const path = join(home, ".mozilla", "firefox", asked, "places.sqlite");
  if (!existsSync(path))
    return {
      path,
      error: `no Firefox profile database at ${path} — the profile name is the folder under ~/.mozilla/firefox`,
    };
  return { path, error: "" };
}

export interface SqlRows {
  rows: Record<string, unknown>[];
  error: string;
}

export async function sqliteRows(db: string, sql: string): Promise<SqlRows> {
  const run = await runCommand({
    binary: SQLITE_BINARY,
    args: ["-json", dbUriOf(db), sql],
    timeoutMs: SQLITE_TIMEOUT_MS,
  });

  if (run.missing)
    return {
      rows: [],
      error: `${SQLITE_BINARY} is not on PATH — mu reads the browser's own places.sqlite with it`,
    };
  if (run.timedOut)
    return {
      rows: [],
      error: `the places read did not finish in ${String(
        Math.round(SQLITE_TIMEOUT_MS / 1000),
      )}s — the browser holds the database open`,
    };
  if (run.code !== 0)
    return {
      rows: [],
      error: `the places read failed: ${(run.stderr || run.stdout).trim()}`,
    };

  const trimmed = run.stdout.trim();
  if (trimmed === "") return { rows: [], error: "" };

  try {
    const parsed: unknown = JSON.parse(trimmed);
    if (!Array.isArray(parsed)) return { rows: [], error: "" };
    return {
      rows: parsed.filter(
        (row): row is Record<string, unknown> =>
          row !== null && typeof row === "object",
      ),
      error: "",
    };
  } catch {
    return { rows: [], error: "" };
  }
}

async function sqliteNumber(db: string, sql: string): Promise<number> {
  const run = await runCommand({
    binary: SQLITE_BINARY,
    args: ["-noheader", dbUriOf(db), sql],
    timeoutMs: SQLITE_TIMEOUT_MS,
  });
  const parsed = Number(run.stdout.trim());
  return Number.isFinite(parsed) ? parsed : 0;
}

const MAX_VISIT_DATE =
  "SELECT COALESCE(MAX(visit_date), 0) FROM moz_historyvisits;";

/**
 * Firefox stores visit dates in microseconds, and a profile migrated from
 * Windows counts them from 1601. The scripts decide which by the newest visit,
 * and mu reads the same table the same way.
 */
export function epochOffsetOf(maxVisitMicros: number, nowSec: number): number {
  const seconds = Math.floor(maxVisitMicros / 1_000_000);
  const plausible =
    seconds >= EPOCH_UNIX_MIN_SEC && seconds <= nowSec + EPOCH_WINDOW_SEC;
  return plausible ? 0 : WINDOWS_EPOCH_OFFSET_SEC;
}

export async function epochOffset(db: string): Promise<number> {
  const max = await sqliteNumber(db, MAX_VISIT_DATE);
  return epochOffsetOf(max, Math.floor(Date.now() / 1000));
}

/** A search term cannot break out of the string literal it is put into. */
export function termsOf(query: string): string[] {
  return query
    .toLowerCase()
    .replace(/[;\\\r\n\t]/g, " ")
    .replace(/'/g, "''")
    .split(/\s+/)
    .filter((term) => term !== "");
}

const likeOn = (term: string, column: string): string =>
  `lower(${column}) LIKE '%' || lower('${term}') || '%'`;

const anyTermMatches = (
  terms: readonly string[],
  urlColumn: string,
  titleColumn: string,
): string =>
  terms
    .map(
      (term) => `(${likeOn(term, urlColumn)} OR ${likeOn(term, titleColumn)})`,
    )
    .join(" OR ");

export function historySql(
  query: string,
  limit: number,
  offset: number,
  offsetSeconds: number,
): string {
  const terms = termsOf(query);
  const where = anyTermMatches(terms, "p.url", "p.title");
  const skip = offset > 0 ? ` OFFSET ${String(offset)}` : "";
  return (
    "SELECT p.url, REPLACE(p.title, x'09', ' ') AS title, COALESCE(p.visit_count, 0) AS visits, " +
    `strftime('%Y-%m-%dT%H:%M:%S', COALESCE(MAX(v.visit_date), 0) / 1000000 - ${String(
      offsetSeconds,
    )}, 'unixepoch', 'localtime') AS last_visited ` +
    "FROM moz_places p JOIN moz_historyvisits v ON v.place_id = p.id " +
    `WHERE ${where} GROUP BY p.id ORDER BY 4 DESC LIMIT ${String(limit)}${skip}`
  );
}

export function bookmarkSql(
  query: string,
  limit: number,
  offset: number,
): string {
  const terms = termsOf(query);
  const where =
    terms.length === 0
      ? "m.type = 1"
      : `m.type = 1 AND (${anyTermMatches(terms, "p.url", "p.title")})`;
  const skip = offset > 0 ? ` OFFSET ${String(offset)}` : "";
  return (
    "SELECT p.url, REPLACE(p.title, x'09', ' ') AS title, COALESCE(m.lastModified, 0) AS added " +
    "FROM moz_bookmarks m JOIN moz_places p ON p.id = m.fk " +
    `WHERE ${where} GROUP BY p.id ORDER BY added DESC LIMIT ${String(limit)}${skip}`
  );
}

export function domainOf(url: string): string {
  try {
    return new URL(url).hostname;
  } catch {
    return url;
  }
}

/** Firefox keeps bookmark dates in microseconds since the Unix epoch. */
export function addedDateOf(micros: number): string {
  if (micros <= 0) return "";
  const date = new Date(Math.floor(micros / 1000));
  const iso = date.toISOString();
  return iso.slice(0, 10);
}

const textOf = (value: unknown): string => String(value ?? "").trim();
const numberOf = (value: unknown): number => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
};

export function bookmarksFrom(
  rows: readonly Record<string, unknown>[],
): BookmarkRecord[] {
  const seen = new Set<string>();
  const rowsOut: BookmarkRecord[] = [];
  for (const row of rows) {
    const url = textOf(row.url);
    if (url === "" || seen.has(url)) continue;
    seen.add(url);
    rowsOut.push({
      title: textOf(row.title),
      url,
      domain: domainOf(url),
      added: addedDateOf(numberOf(row.added)),
    });
  }
  return rowsOut;
}

export function historyFrom(
  rows: readonly Record<string, unknown>[],
): HistoryRecord[] {
  return rows.map((row) => ({
    url: textOf(row.url),
    title: textOf(row.title),
    lastVisited: textOf(row.last_visited),
    visits: numberOf(row.visits),
  }));
}
