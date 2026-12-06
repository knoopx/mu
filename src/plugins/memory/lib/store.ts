import type { MemoryPage } from "../../core/lib/plugin/host";

import {
  DEFAULT_RESULT_LIMIT,
  RECORD_MAX_CHARS,
  MAX_RESULT_LIMIT,
  REASON_MAX,
  SUMMARY_MAX,
} from "../constants";
import { memoryDbPath, openMemoryDb } from "./db";
import {
  rowOf,
  rowsOf,
  type SqlParam,
  type SqlRow,
  type Sqlite,
} from "../../core/lib/utils/sql";
import {
  builtinConceptsOf,
  builtinOf,
  builtinPageNamed,
  isBuiltinPage,
  refusalOf,
} from "./builtin";
import { kindOf } from "./kinds";
import {
  conceptOfRow,
  revisionOfRow,
  snapshotOf,
  versionOfRow,
} from "./records";
import { MEMORY_COLUMNS } from "./schema";
import { searchExpressionOf, sortConcepts } from "./search";
import { storeFiguresOf } from "./graph";
import {
  acceptedAll,
  attributesField,
  importanceField,
  keptOrGiven,
  linksField,
  nameField,
  scanWrite,
  tagsField,
  textField,
} from "./safety";
import { queryTokensOf, scoreConcept } from "./search";
import type {
  Concept,
  MemoryKind,
  MemoryRevision,
  MemoryScope,
  MemoryState,
  MemoryVersion,
  ReadScope,
} from "../types";

const SNAPSHOT_ROWS = 1_000;

export interface WriteOutcome {
  status: "ok" | "not-found" | "conflict" | "rejected" | "failed";
  concept: Concept | null;
  error: string;
}

export interface ConceptInput {
  scope?: unknown;
  name?: unknown;
  kind?: unknown;
  summary?: unknown;
  details?: unknown;
  tags?: unknown;
  attributes?: unknown;
  links?: unknown;
  importance?: unknown;
  reason?: unknown;
  sessionId?: string;
}

export interface ConceptChange extends ConceptInput {
  name: string;
  expectedVersion?: number;
}

export interface StorePaths {
  db?: string;

  projectId?: string;
}

// A kind cut, or null for every kind.
export type KindCut = readonly MemoryKind[] | null;

const kindsSql = (kinds: KindCut): { sql: string; params: SqlParam[] } =>
  kinds === null || kinds.length === 0
    ? { sql: "", params: [] }
    : {
        sql: ` AND m.kind IN (${kinds.map(() => "?").join(", ")})`,
        params: [...kinds],
      };

export interface ConceptPage {
  concepts: Concept[];
  total: number;

  refused: number;
}

const EMPTY_STATE: MemoryState = {
  concepts: [],
  loadedAt: 0,
  error: "",
  refused: 0,
  db: "",
  projectId: "",
  loaded: false,
};

const EMPTY_PAGE: ConceptPage = { concepts: [], total: 0, refused: 0 };

function scopeSql(
  scope: ReadScope,
  projectId: string,
): { sql: string; params: SqlParam[] } {
  const project = projectId === "" ? "missing" : projectId;
  if (scope === "global") return { sql: "m.scope = 'global'", params: [] };
  if (scope === "project")
    return {
      sql: "m.scope = 'project' AND m.project_id = ?",
      params: [project],
    };
  return {
    sql: "(m.scope = 'global' OR (m.scope = 'project' AND m.project_id = ?))",
    params: [project],
  };
}

const CATALOG_ORDER = `ORDER BY
  CASE WHEN m.scope = 'project' THEN 0 ELSE 1 END,
  m.importance DESC, COALESCE(m.last_accessed_at, 0) DESC,
  m.updated_at DESC, m.name ASC`;

const versionClash = (found: Concept, expected: number): WriteOutcome => ({
  status: "conflict",
  concept: found,
  error: `version conflict for ${found.name}: asked for ${String(
    expected,
  )}, current ${String(found.version)}`,
});

const notStored = (name: string): WriteOutcome => ({
  status: "not-found",
  concept: null,
  error: `no concept named "${name}" is stored in this project's or the user's records`,
});

const nothingNamed = (change: ConceptChange): boolean =>
  change.summary === undefined &&
  change.details === undefined &&
  change.kind === undefined &&
  change.tags === undefined &&
  change.attributes === undefined &&
  change.links === undefined &&
  change.importance === undefined;

const isClash = (error: unknown): boolean =>
  error instanceof Error && error.message.includes("UNIQUE constraint failed");

export class MemoryStore {
  private opened: Sqlite;
  private readonly projectId: string;
  private state: MemoryState = EMPTY_STATE;

  // The built-in pages arrive from the plugin host, not from the file.
  private sources: () => MemoryPage[] = () => [];

  private session = "";

  constructor(paths: StorePaths = {}) {
    this.projectId = paths.projectId ?? process.cwd();
    this.opened =
      paths.db === ""
        ? {
            db: null,
            path: "",
            error: "the memory store is turned off for this window",
          }
        : openMemoryDb(paths.db ?? memoryDbPath());
  }

  setSources(sources: () => MemoryPage[]): void {
    this.sources = sources;
    if (this.state.loaded) this.reload();
  }

  noteSession(id: string): void {
    this.session = id;
  }

  get sessionId(): string {
    return this.session;
  }

  counts(): { held: number; links: number; builtin: number; written: number } {
    const concepts = this.ensureLoaded().concepts;
    const figures = storeFiguresOf(concepts);
    const builtin = concepts.filter((concept) => isBuiltinPage(concept)).length;
    return {
      held: figures.concepts,
      links: figures.links,
      builtin,
      written: figures.concepts - builtin,
    };
  }

  private builtinPages(scope: ReadScope, kinds: KindCut): Concept[] {
    const pages = builtinConceptsOf(this.sources());
    return pages.filter(
      (page) =>
        // A built-in page belongs to the build, so every folder reads it and
        // no folder's own cut holds it.
        scope !== "project" &&
        (kinds === null || kinds.length === 0 || kinds.includes(page.kind)),
    );
  }

  get current(): MemoryState {
    return this.state;
  }

  get paths(): string {
    return this.opened.path;
  }

  get project(): string {
    return this.projectId;
  }

  get reachable(): boolean {
    return this.opened.db !== null;
  }

  private unreachable(): WriteOutcome | null {
    if (this.opened.db !== null) return null;
    return {
      status: "failed",
      concept: null,
      error:
        this.opened.error === ""
          ? "the memory store is not open in this window"
          : this.opened.error,
    };
  }

  private database() {
    if (this.opened.db === null)
      throw new Error(
        this.opened.error === ""
          ? "the memory store is not open"
          : this.opened.error,
      );
    return this.opened.db;
  }

  private transaction(run: () => void): void {
    this.database().transaction(run)();
  }

  reload(): MemoryState {
    const page = this.read("all", SNAPSHOT_ROWS, null);
    this.state = {
      concepts: sortConcepts([
        ...this.builtinPages("all", null),
        ...page.concepts,
      ]),
      loadedAt: Date.now(),
      error: this.opened.error,
      refused: page.refused,
      db: this.opened.path,
      projectId: this.projectId,
      loaded: this.opened.db !== null,
    };
    return this.state;
  }

  ensureLoaded(): MemoryState {
    return this.state.loaded ? this.state : this.reload();
  }

  private read(scope: ReadScope, limit: number, kinds: KindCut): ConceptPage {
    if (this.opened.db === null) return EMPTY_PAGE;
    const scoped = scopeSql(scope, this.projectId);
    const cut = kindsSql(kinds);
    const where = `${scoped.sql}${cut.sql}`;
    const params = [...scoped.params, ...cut.params];
    const rows = rowsOf(
      this.database(),
      `SELECT ${MEMORY_COLUMNS} FROM memories m
       WHERE ${where}
       ${CATALOG_ORDER} LIMIT ?`,
      [...params, limit],
    );
    const count = rowOf(
      this.database(),
      `SELECT COUNT(*) AS count FROM memories m WHERE ${where}`,
      params,
    );
    return parsed(rows, count);
  }

  list(
    scope: ReadScope = "all",
    limit: number = MAX_RESULT_LIMIT,
    kinds: KindCut = null,
  ): ConceptPage {
    this.ensureLoaded();
    const bounded = Math.max(1, Math.min(SNAPSHOT_ROWS, Math.round(limit)));
    const page = this.read(scope, bounded, kinds);
    const pages = this.builtinPages(scope, kinds);
    if (pages.length === 0) return page;
    const merged = sortConcepts([...pages, ...page.concepts]);
    return {
      concepts: merged.slice(0, bounded),
      total: page.total + pages.length,
      refused: page.refused,
    };
  }

  get(name: string, scope: ReadScope = "all", touch = true): Concept | null {
    if (this.opened.db === null) return null;
    const asked = name.trim().toLowerCase();
    if (asked === "") return null;

    const page = this.builtinPages(scope, null).find(
      (entry) => entry.name === asked,
    );
    if (page !== undefined) return page;

    const scoped = scopeSql(scope, this.projectId);
    const row = rowOf(
      this.database(),
      `SELECT ${MEMORY_COLUMNS} FROM memories m
       WHERE m.name = ? AND ${scoped.sql}`,
      [asked, ...scoped.params],
    );
    if (row === null) return null;
    const found = conceptOfRow(row);
    if (found === null) return null;

    if (touch)
      this.database().run(
        `UPDATE memories SET last_accessed_at = ?, access_count = access_count + 1
         WHERE name = ?`,
        [Date.now(), found.name],
      );
    return found;
  }

  search(
    query: string,
    scope: ReadScope = "all",
    limit: number = DEFAULT_RESULT_LIMIT,
    kinds: KindCut = null,
  ): ConceptPage {
    const bounded = Math.max(1, Math.min(MAX_RESULT_LIMIT, Math.round(limit)));
    const pages = this.matchedPages(query, scope, kinds);
    if (this.opened.db === null) return pageOfConcepts(pages, pages.length);
    const expression = searchExpressionOf(query);
    if (expression === "") return pageOfConcepts(pages, pages.length);

    const scoped = scopeSql(scope, this.projectId);
    const cut = kindsSql(kinds);
    const where = `memories_fts MATCH ? AND ${scoped.sql}${cut.sql}`;
    const params = [...scoped.params, ...cut.params];

    const rows = rowsOf(
      this.database(),
      `SELECT ${MEMORY_COLUMNS} FROM memories_fts f
       JOIN memories m ON m.name = f.memory_name
       WHERE ${where}
       ORDER BY bm25(memories_fts, 0.0, 12.0, 6.0, 1.5, 5.0),
                m.importance DESC, m.updated_at DESC
       LIMIT ?`,
      [expression, ...params, bounded],
    );
    const count = rowOf(
      this.database(),
      `SELECT COUNT(*) AS count FROM memories_fts f
       JOIN memories m ON m.name = f.memory_name WHERE ${where}`,
      [expression, ...params],
    );
    const stored = parsed(rows, count);
    if (pages.length === 0) return stored;

    // A built-in page is an instruction the model has to follow, so it stands
    // before the records that merely mention the same words.
    const held = new Set(pages.map((page) => page.name));
    const merged = [
      ...pages,
      ...stored.concepts.filter((concept) => !held.has(concept.name)),
    ].slice(0, bounded);
    return {
      concepts: merged,
      total: stored.total + pages.length,
      refused: stored.refused,
    };
  }

  // The built-in pages are not in the file, so they are matched over
  // here, with the same field weights a stored record gets.
  private matchedPages(
    query: string,
    scope: ReadScope,
    kinds: KindCut,
  ): Concept[] {
    const tokens = queryTokensOf(query);
    const pages = this.builtinPages(scope, kinds);
    if (tokens.length === 0 || pages.length === 0) return pages;
    const scored = pages
      .map((page) => ({ page, score: scoreConcept(page, tokens).score }))
      .filter((entry) => entry.score > 0)
      .sort((left, right) => right.score - left.score);
    return scored.map((entry) => entry.page);
  }

  history(name: string, limit: number = DEFAULT_RESULT_LIMIT): MemoryVersion[] {
    return this.historyRows(name, limit)
      .map(versionOfRow)
      .filter((entry): entry is MemoryVersion => entry !== null);
  }

  revisions(name: string, limit: number = MAX_RESULT_LIMIT): MemoryRevision[] {
    return this.historyRows(name, limit)
      .map(revisionOfRow)
      .filter((entry): entry is MemoryRevision => entry !== null);
  }

  private historyRows(name: string, limit: number): SqlRow[] {
    const asked = name.trim();
    if (asked === "" || this.opened.db === null) return [];

    return rowsOf(
      this.database(),
      `SELECT h.version, h.action, h.snapshot_json, h.session_id,
              h.write_reason, h.created_at
       FROM memory_history h WHERE h.memory_name = ?
       ORDER BY h.version DESC
       LIMIT ?`,
      [asked, Math.max(1, Math.min(MAX_RESULT_LIMIT, Math.round(limit)))],
    );
  }

  add(input: ConceptInput): WriteOutcome {
    const blocked = this.unreachable();
    if (blocked !== null) return blocked;

    const scope: MemoryScope = input.scope === "global" ? "global" : "project";
    if (scope === "project" && this.projectId === "")
      return {
        status: "rejected",
        concept: null,
        error:
          'project memory needs a working folder; pass scope: "global" to remember this across projects',
      };

    const fields = acceptedAll({
      name: nameField(input.name),
      summary: textField("summary", input.summary, SUMMARY_MAX, true),
      details: textField("details", input.details, RECORD_MAX_CHARS),
      reason: textField("reason", input.reason, REASON_MAX, true),
      tags: tagsField(input.tags),
      attributes: attributesField(input.attributes),
      links: linksField(input.links),
      importance: importanceField(input.importance),
    });
    if (!fields.ok)
      return { status: "rejected", concept: null, error: fields.error };
    const {
      name,
      summary,
      details,
      reason,
      tags,
      attributes,
      links,
      importance,
    } = fields.value;

    const builtin = this.builtinPages("all", null).find(
      (page) => page.name === name,
    );
    if (builtin !== undefined)
      return {
        status: "rejected",
        concept: null,
        error: refusalOf(name, builtinOf(builtin)),
      };

    const kind: MemoryKind = kindOf(input.kind);
    const unsafe = scanWrite({
      summary,
      details,
      tags,
      attributes,
      links,
      reason,
    });
    if (unsafe !== "")
      return {
        status: "rejected",
        concept: null,
        error: `the memory ${unsafe}; nothing was written`,
      };

    const now = Date.now();
    const projectId = scope === "global" ? null : this.projectId;
    const session = input.sessionId ?? this.session;
    const concept: Concept = {
      name,
      kind,
      scope,
      projectId,
      summary,
      details,
      tags,
      attributes,
      links,
      importance,
      version: this.nextVersionOf(name),
      createdAt: now,
      updatedAt: now,
      accessedAt: now,
      accessCount: 0,
      sessionId: session,
      writeReason: reason,
    };

    return this.commit(
      () => {
        this.database().run(
          `INSERT INTO memories (
             name, scope, project_id, summary, details, kind,
             tags_json, attributes_json, links_json, importance,
             session_id, write_reason, version, created_at, updated_at,
             last_accessed_at, access_count
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)`,
          [
            concept.name,
            concept.scope,
            concept.projectId,
            concept.summary,
            concept.details,
            concept.kind,
            JSON.stringify(concept.tags),
            JSON.stringify(concept.attributes),
            JSON.stringify(concept.links),
            concept.importance,
            concept.sessionId,
            concept.writeReason,
            concept.version,
            concept.createdAt,
            concept.updatedAt,
            concept.accessedAt,
          ],
        );
        this.insertHistory(concept, "create", concept.sessionId, reason);
      },
      concept,
      () => {
        const clash = this.holderOf(name);
        return {
          status: "conflict",
          concept: clash,
          error: `the name "${name}" already stands${
            clash === null ? "" : ` for ${this.holderWords(clash)}`
          }; update that record instead of writing a second one`,
        };
      },
    );
  }

  /**
   * The name one write asked for, checked the way `update` and `forget` check
   * it: a built-in page is refused, a name holding no record is not found, and a
   * version that no longer stands is a conflict. The record comes back held under
   * `held`, so a caller only reads it once it knows its write may go.
   */
  private askedRecord(
    name: string,
    expectedVersion: number | undefined,
  ): { held: Concept } | WriteOutcome {
    const asked = name.trim().toLowerCase();
    const current = this.get(asked, "all", false);

    if (builtinPageNamed(asked, this.sources()))
      return {
        status: "rejected",
        concept: current,
        error: refusalOf(asked, pluginHolding(this.sources(), asked)),
      };
    if (current === null) return notStored(name);
    if (expectedVersion !== undefined && expectedVersion !== current.version)
      return versionClash(current, expectedVersion);

    return { held: current };
  }

  update(change: ConceptChange): WriteOutcome {
    const blocked = this.unreachable();
    if (blocked !== null) return blocked;

    const found = this.askedRecord(change.name, change.expectedVersion);
    if (!("held" in found)) return found;
    const current = found.held;

    if (nothingNamed(change))
      return {
        status: "rejected",
        concept: current,
        error:
          "name at least one field to change: summary, details, kind, tags, attributes, links or importance",
      };

    const fields = acceptedAll({
      reason: textField("reason", change.reason, REASON_MAX, true),
      summary: keptOrGiven(change.summary, current.summary, (value) =>
        textField("summary", value, SUMMARY_MAX, true),
      ),
      details: keptOrGiven(change.details, current.details, (value) =>
        textField("details", value, RECORD_MAX_CHARS),
      ),
      tags: keptOrGiven(change.tags, current.tags, tagsField),
      attributes: keptOrGiven(
        change.attributes,
        current.attributes,
        attributesField,
      ),
      links: keptOrGiven(change.links, current.links, linksField),
      importance: keptOrGiven(
        change.importance,
        current.importance,
        importanceField,
      ),
    });
    if (!fields.ok)
      return { status: "rejected", concept: null, error: fields.error };
    const { reason, summary, details, tags, attributes, links, importance } =
      fields.value;

    const unsafe = scanWrite({
      summary,
      details,
      tags,
      attributes,
      links,
      reason,
    });
    if (unsafe !== "")
      return {
        status: "rejected",
        concept: null,
        error: `the memory ${unsafe}; nothing was written`,
      };

    const now = Date.now();
    const updated: Concept = {
      ...current,
      kind: change.kind === undefined ? current.kind : kindOf(change.kind),
      summary,
      details,
      tags,
      attributes,
      links,
      importance,
      sessionId: change.sessionId ?? this.session,
      version: current.version + 1,
      updatedAt: now,
      accessedAt: now,
      writeReason: reason,
    };

    return this.commit(() => {
      const result = this.database().run(
        `UPDATE memories SET
             summary = ?, details = ?, kind = ?, tags_json = ?, attributes_json = ?,
             links_json = ?, importance = ?, session_id = ?,
             write_reason = ?, version = ?, updated_at = ?,
             last_accessed_at = ?
           WHERE name = ? AND version = ?`,
        [
          updated.summary,
          updated.details,
          updated.kind,
          JSON.stringify(updated.tags),
          JSON.stringify(updated.attributes),
          JSON.stringify(updated.links),
          updated.importance,
          updated.sessionId,
          updated.writeReason,
          updated.version,
          updated.updatedAt,
          updated.accessedAt,
          updated.name,
          current.version,
        ],
      );
      if (result.changes !== 1) throw new ConcurrentChange(updated.name);
      this.insertHistory(updated, "update", updated.sessionId, reason);
    }, updated);
  }

  forget(
    name: string,
    expectedVersion: number | undefined,
    reason: string,
  ): WriteOutcome {
    const blocked = this.unreachable();
    if (blocked !== null) return blocked;

    const found = this.askedRecord(name, expectedVersion);
    if (!("held" in found)) return found;
    const current = found.held;

    const why = textField("reason", reason, REASON_MAX, true);
    if (!why.ok) return { status: "rejected", concept: null, error: why.error };

    const now = Date.now();
    const gone: Concept = {
      ...current,
      version: current.version + 1,
      updatedAt: now,
      writeReason: why.value,
    };

    return this.commit(() => {
      const result = this.database().run(
        `DELETE FROM memories WHERE name = ? AND version = ?`,
        [gone.name, current.version],
      );
      if (result.changes !== 1) throw new ConcurrentChange(gone.name);
      this.insertHistory(gone, "forget", this.session, why.value);
    }, gone);
  }

  private commit(
    write: () => void,
    concept: Concept,
    clash?: () => WriteOutcome,
  ): WriteOutcome {
    try {
      this.transaction(write);
    } catch (error) {
      if (error instanceof ConcurrentChange) return this.concurrent(error.name);
      if (isClash(error) && clash !== undefined) return clash();
      return {
        status: "failed",
        concept: null,
        error: `the write did not land: ${
          error instanceof Error ? error.message : String(error)
        }`,
      };
    }
    this.reload();
    return { status: "ok", concept, error: "" };
  }

  // The counter stands on the record's history, not on its row, so a name a
  // later window reuses carries on counting instead of restarting at v1.
  private nextVersionOf(name: string): number {
    const held = rowOf(
      this.database(),
      `SELECT MAX(version) AS version FROM memory_history WHERE memory_name = ?`,
      [name],
    )?.["version"];
    const top = typeof held === "bigint" ? Number(held) : Number(held ?? 0);
    return Number.isFinite(top) ? top + 1 : 1;
  }

  private insertHistory(
    concept: Concept,
    action: MemoryVersion["action"],
    session: string,
    reason: string,
  ): void {
    this.database().run(
      `INSERT INTO memory_history (
         memory_name, version, action, snapshot_json, session_id, write_reason, created_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        concept.name,
        concept.version,
        action,
        snapshotOf(concept),
        session,
        reason,
        concept.updatedAt,
      ],
    );
  }

  // A name is one record's across the whole store, so a clash names whichever
  // record holds it, in this folder or anywhere else.
  private holderOf(name: string): Concept | null {
    if (this.opened.db === null) return null;
    const row = rowOf(
      this.database(),
      `SELECT ${MEMORY_COLUMNS} FROM memories m WHERE m.name = ?`,
      [name],
    );
    return row === null ? null : conceptOfRow(row);
  }

  // The clash names whose memory holds the name, so a writer can tell this
  // folder's record from the user's own or another folder's.
  private holderWords(concept: Concept): string {
    if (concept.scope === "global") return "the user's own memory";
    return concept.projectId === this.projectId
      ? "this project's memory"
      : `the memory of ${concept.projectId ?? "another folder"}`;
  }

  private concurrent(name: string): WriteOutcome {
    return {
      status: "conflict",
      concept: this.get(name, "all", false),
      error: `"${name}" changed while this write was being made; re-read it and apply the change again`,
    };
  }
}

class ConcurrentChange extends Error {
  constructor(override readonly name: string) {
    super(`"${name}" changed concurrently`);
  }
}

const pluginHolding = (sources: readonly MemoryPage[], name: string): string =>
  sources.find((source) => source.name === name)?.plugin ?? "";

const pageOfConcepts = (concepts: Concept[], total: number): ConceptPage => ({
  concepts,
  total,
  refused: 0,
});

function parsed(rows: unknown[], count: unknown): ConceptPage {
  const concepts: Concept[] = [];
  let refused = 0;
  for (const row of rows) {
    const concept = conceptOfRow(row as Record<string, unknown>);
    if (concept === null) refused += 1;
    else concepts.push(concept);
  }
  const total =
    typeof count === "object" && count !== null
      ? Number((count as Record<string, unknown>).count ?? concepts.length)
      : concepts.length;
  return {
    concepts,
    total: Number.isFinite(total) ? total : concepts.length,
    refused,
  };
}

export const memoryStore = new MemoryStore();
