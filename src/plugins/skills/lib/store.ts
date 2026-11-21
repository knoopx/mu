import type { PluginSkill } from "../../core/lib/plugin/host";
import { ftsExpressionOf, ftsWeights } from "../../core/lib/utils/fts";
import { rowOf, rowsOf, type Sqlite } from "../../core/lib/utils/sql";
import {
  SEARCH_MAX_LIMIT,
  SEARCH_TERM_LIMIT,
  SEARCH_WEIGHTS,
  SNIPPET_COLUMN,
  SNIPPET_WORDS,
} from "../constants";
import { MAX_REVISION_ROWS } from "../constants";
import type { SkillHit, SkillRevision, SkillRow, SkillShelf } from "../types";
import { openSkillsDb, skillsDbPath } from "./db";
import { pagesOf, searchOverlay } from "./overlay";
import { hitOfRow, revisionOfRow, skillOfRow } from "./rows";
import { SKILL_COLUMNS, SKILL_REVISION_COLUMNS } from "./schema";
import { planOf, slugOf, type SkillWrite } from "./write";

const RANK = `ORDER BY s.access_count DESC, s.updated_at DESC, s.name`;

const INSERT = `
  INSERT INTO skills(
    name, description, body, reason, session_id, version,
    created_at, updated_at, accessed_at, access_count, related
  ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL, 0, ?)`;

const REPLACE = `
  UPDATE skills
     SET description = ?, body = ?, reason = ?, related = ?,
         version = version + 1, updated_at = ?
   WHERE name = ? AND version = ?`;

const nextVersionOf = (db: Sqlite["db"], name: string): number => {
  if (db === null) return 1;
  const held = rowOf(
    db,
    `SELECT MAX(version) AS version FROM skill_revisions WHERE name = ?`,
    [name],
  )?.["version"];
  const top = typeof held === "bigint" ? Number(held) : Number(held ?? 0);
  return Number.isFinite(top) ? top + 1 : 1;
};

const snapshotJson = (page: {
  description: string;
  body: string;
  reason: string;
  related: readonly string[];
}): string =>
  JSON.stringify({
    description: page.description,
    body: page.body,
    reason: page.reason,
    related: [...page.related],
  });

const recordRevision = (
  db: Sqlite["db"],
  entry: {
    name: string;
    version: number;
    action: SkillRevision["action"];
    snapshot: string;
    reason: string;
    sessionId: string;
    at: number;
  },
): void => {
  if (db === null) return;
  db.run(
    `INSERT INTO skill_revisions (
       name, version, action, snapshot_json, write_reason, session_id, created_at
     ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [
      entry.name,
      entry.version,
      entry.action,
      entry.snapshot,
      entry.reason,
      entry.sessionId,
      entry.at,
    ],
  );
};

export interface SkillStorePaths {
  db?: string;
}

export type StoreOutcome =
  | { status: "written"; name: string; version: number }
  | { status: "forgotten"; name: string; version: number }
  | { status: "conflict"; name: string; why: string; current: SkillRow | null }
  | { status: "not-found"; name: string; names: string[] }
  | { status: "rejected"; name: string; error: string };

export type WriteResult = Exclude<
  StoreOutcome,
  { status: "forgotten" | "not-found" }
>;

export type ForgetResult = Exclude<StoreOutcome, { status: "written" }>;

export class SkillStore {
  private readonly opened: Sqlite;

  private session = "";

  constructor(
    private readonly overlay: () => PluginSkill[],
    paths: SkillStorePaths = {},
  ) {
    this.opened =
      paths.db === ""
        ? {
            db: null,
            path: "",
            error: "the skill store is turned off for this window",
          }
        : openSkillsDb(paths.db ?? skillsDbPath());
  }

  get error(): string {
    return this.opened.error;
  }

  get path(): string {
    return this.opened.path;
  }

  setSession(id: string): void {
    this.session = id;
  }

  shelf(): SkillShelf {
    const built = pagesOf(this.overlay());
    const written = this.storedRows();
    return {
      rows: [...built, ...written],
      written: written.length,
      built: built.length,
      error: this.opened.error,
    };
  }

  names(): string[] {
    return this.shelf().rows.map((row) => row.name);
  }

  find(name: string): SkillRow | null {
    const asked = slugOf(name);
    const built = pagesOf(this.overlay()).find((page) => page.name === asked);
    return built ?? this.storedRow(asked);
  }

  open(name: string): SkillRow | null {
    const asked = slugOf(name);
    const built = pagesOf(this.overlay()).find((page) => page.name === asked);
    if (built !== undefined) return built;

    const db = this.opened.db;
    if (db === null) return null;
    db.run(
      `UPDATE skills SET accessed_at = ?, access_count = access_count + 1 WHERE name = ?`,
      [Date.now(), asked],
    );
    return this.storedRow(asked);
  }

  search(
    query: string,
    limit: number,
  ): {
    hits: SkillHit[];
    total: number;
    built: number;
    stored: number;
  } {
    const bounded = Math.max(1, Math.min(SEARCH_MAX_LIMIT, Math.round(limit)));
    const built = searchOverlay(pagesOf(this.overlay()), query, bounded);

    const db = this.opened.db;
    const expression = skillExpressionOf(query);
    if (db === null || expression === "")
      return {
        hits: built.hits,
        total: built.total,
        built: built.total,
        stored: 0,
      };

    const stored = rowsOf(
      db,
      `SELECT ${SKILL_COLUMNS},
              snippet(skills_fts, ${String(SNIPPET_COLUMN)}, '', '', ' … ', ${String(
                SNIPPET_WORDS,
              )}) AS snippet
         FROM skills_fts
         JOIN skills s ON s.name = skills_fts.page
        WHERE skills_fts MATCH ?
        ORDER BY bm25(skills_fts, ${ftsWeights([...SEARCH_WEIGHTS])})
        LIMIT ?`,
      [expression, bounded],
    ).map(hitOfRow);

    const counted = Number(
      rowOf(
        db,
        `SELECT COUNT(*) AS total FROM skills_fts WHERE skills_fts MATCH ?`,
        [expression],
      )?.["total"] ?? 0,
    );

    return {
      hits: [...built.hits, ...stored],
      total: built.total + counted,
      built: built.total,
      stored: counted,
    };
  }

  write(write: SkillWrite): WriteResult {
    const db = this.opened.db;
    const asked = slugOf(write.name ?? "");
    if (db === null)
      return { status: "rejected", name: asked, error: this.opened.error };

    const plan = planOf(write, this.find(asked));
    if (plan.status === "rejected" || plan.status === "conflict") return plan;

    const now = Date.now();
    try {
      if (plan.status === "insert") {
        const version = nextVersionOf(db, plan.name);
        db.run(INSERT, [
          plan.name,
          plan.description,
          plan.body,
          plan.reason,
          this.session,
          version,
          now,
          now,
          JSON.stringify(plan.related),
        ]);
        recordRevision(db, {
          name: plan.name,
          version,
          action: "write",
          snapshot: snapshotJson(plan),
          reason: plan.reason,
          sessionId: this.session,
          at: now,
        });
        return { status: "written", name: plan.name, version };
      }

      const moved = db.run(REPLACE, [
        plan.description,
        plan.body,
        plan.reason,
        JSON.stringify(plan.related),
        now,
        plan.name,
        plan.expected,
      ]);
      if (moved.changes === 0)
        return {
          status: "conflict",
          name: plan.name,
          current: this.storedRow(plan.name),
          why: `"${plan.name}" changed while this write was on its way. Read it again before you overwrite it.`,
        };

      recordRevision(db, {
        name: plan.name,
        version: plan.expected + 1,
        action: "replace",
        snapshot: snapshotJson(plan),
        reason: plan.reason,
        sessionId: this.session,
        at: now,
      });

      return { status: "written", name: plan.name, version: plan.expected + 1 };
    } catch (error) {
      return {
        status: "conflict",
        name: plan.name,
        current: this.storedRow(plan.name),
        why: `"${plan.name}" could not be written: ${
          error instanceof Error ? error.message : String(error)
        }`,
      };
    }
  }

  forget(name: string, version?: number): ForgetResult {
    const db = this.opened.db;
    const asked = slugOf(name);
    if (db === null)
      return { status: "rejected", name: asked, error: this.opened.error };

    const built = pagesOf(this.overlay()).find((page) => page.name === asked);
    if (built !== undefined)
      return {
        status: "rejected",
        name: asked,
        error: `"${asked}" is a page this build ships in ${built.plugin}'s own code — it is not in the store, so this window cannot drop it.`,
      };

    const current = this.storedRow(asked);
    if (current === null)
      return { status: "not-found", name: asked, names: this.names() };

    const expected =
      typeof version === "number" && Number.isFinite(version)
        ? Math.trunc(version)
        : current.version;
    if (expected !== current.version)
      return {
        status: "conflict",
        name: asked,
        current,
        why: `"${asked}" is at v${String(current.version)}, not the v${String(expected)} you read.`,
      };

    db.run(`DELETE FROM skills WHERE name = ? AND version = ?`, [
      asked,
      expected,
    ]);

    recordRevision(db, {
      name: asked,
      version: expected + 1,
      action: "forget",
      snapshot: snapshotJson(current),
      reason: "",
      sessionId: this.session,
      at: Date.now(),
    });
    return { status: "forgotten", name: asked, version: expected };
  }

  revisionsOf(
    name: string,
    limit: number = MAX_REVISION_ROWS,
  ): { error: string; revisions: SkillRevision[] } {
    const db = this.opened.db;
    const asked = slugOf(name);
    if (db === null) return { error: this.opened.error, revisions: [] };
    const rows = rowsOf(
      db,
      `SELECT ${SKILL_REVISION_COLUMNS}
         FROM skill_revisions r
        WHERE r.name = ?
        ORDER BY r.version DESC
        LIMIT ?`,
      [asked, Math.max(1, Math.round(limit))],
    );
    return { error: "", revisions: rows.map(revisionOfRow) };
  }

  close(): void {
    this.opened.db?.close();
  }

  private storedRows(): SkillRow[] {
    const db = this.opened.db;
    if (db === null) return [];
    return rowsOf(db, `SELECT ${SKILL_COLUMNS} FROM skills s ${RANK}`).map(
      skillOfRow,
    );
  }

  private storedRow(name: string): SkillRow | null {
    const db = this.opened.db;
    if (db === null) return null;
    const row = rowOf(
      db,
      `SELECT ${SKILL_COLUMNS} FROM skills s WHERE s.name = ?`,
      [name],
    );
    return row === null ? null : skillOfRow(row);
  }
}

export const skillExpressionOf = (query: string): string =>
  ftsExpressionOf(query, SEARCH_TERM_LIMIT);
