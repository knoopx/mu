import { openGuardrailsDb, guardrailsDbPath } from "./db";
import {
  fixtureFromRow,
  fixtureSnapshot,
  fixtureToRow,
  ruleFromRow,
  ruleSnapshot,
  ruleToRow,
} from "./rows";
import { assertUsableRule } from "./rules";
import type { GuardrailFixture, GuardrailRule } from "../types";

export interface GuardrailWrite {
  changed: number;

  error: string;
}

const REFUSED = (error: unknown): GuardrailWrite => ({
  changed: 0,
  error: error instanceof Error ? error.message : String(error),
});

type Writer = {
  run: (
    sql: string,
    params?: readonly unknown[] | Record<string, unknown>,
  ) => void;
  query: (sql: string) => {
    get: (...params: unknown[]) => unknown;
    all: (...params: unknown[]) => unknown[];
  };
};

function write(
  path: string,
  reason: string,
  body: (db: Writer) => number,
): GuardrailWrite {
  const sqlite = openGuardrailsDb(path);
  if (sqlite.db === null) return { changed: 0, error: sqlite.error };
  const db = sqlite.db as unknown as Writer;
  try {
    db.run("BEGIN");
    const changed = body(db);
    db.run("COMMIT");
    return { changed, error: "" };
  } catch (error) {
    try {
      db.run("ROLLBACK");
    } catch {}
    return REFUSED(error);
  }
}

export function setDomainArmed(
  name: string,
  armed: boolean,
  reason: string,
  path: string = guardrailsDbPath(),
): GuardrailWrite {
  return write(path, reason, (db) => {
    db.run(
      "UPDATE guardrail_domains SET armed = ?, updated_at = ? WHERE name = ?",
      [armed ? 1 : 0, Date.now(), name],
    );
    return name === "" ? 0 : 1;
  });
}

const ruleRevision = (
  db: Writer,
  entry: {
    ruleId: string;
    version: number;
    action: string;
    snapshot: string;
    reason: string;
    sessionId: string | null;
    at: number;
  },
): void => {
  db.run(
    `INSERT INTO guardrail_rule_revisions (rule_id, version, action, snapshot_json, write_reason, session_id, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [
      entry.ruleId,
      entry.version,
      entry.action,
      entry.snapshot,
      entry.reason,
      entry.sessionId,
      entry.at,
    ],
  );
};

type SwitchedRule = GuardrailRule & { armed: boolean; version: number };

const switchRule = (
  path: string,
  reason: string,
  rule: SwitchedRule,
  sessionId: string | null,
  action: string,
  armedAfter: boolean,
  stamp: (db: Writer, version: number, at: number) => void,
): GuardrailWrite =>
  write(path, reason, (db) => {
    const version = rule.version + 1;
    const at = Date.now();
    stamp(db, version, at);
    ruleRevision(db, {
      ruleId: rule.id,
      version,
      action,
      snapshot: ruleSnapshot(rule, armedAfter),
      reason,
      sessionId,
      at,
    });
    return 1;
  });

export function setRuleArmed(
  rule: SwitchedRule,
  armed: boolean,
  reason: string,
  sessionId: string | null = null,
  path: string = guardrailsDbPath(),
): GuardrailWrite {
  return switchRule(
    path,
    reason,
    rule,
    sessionId,
    armed ? "arm" : "disarm",
    armed,
    (db, version, at) =>
      db.run(
        "UPDATE guardrail_rules SET armed = ?, version = ?, write_reason = ?, updated_at = ? WHERE id = ?",
        [armed ? 1 : 0, version, reason, at, rule.id],
      ),
  );
}

export function removeRule(
  rule: SwitchedRule,
  reason: string,
  sessionId: string | null = null,
  path: string = guardrailsDbPath(),
): GuardrailWrite {
  return switchRule(
    path,
    reason,
    rule,
    sessionId,
    "remove",
    false,
    (db, version, at) =>
      db.run(
        "UPDATE guardrail_rules SET armed = 0, version = ?, write_reason = ?, updated_at = ?, deleted_at = ? WHERE id = ?",
        [version, reason, at, at, rule.id],
      ),
  );
}

export interface GuardrailRuleDraft {
  rule: GuardrailRule;

  ordinal?: number;

  expectedVersion?: number;
}

export interface GuardrailRuleRefusal {
  id: string;

  reason: string;
}

export interface GuardrailRuleWrite {
  changed: number;
  error: string;

  created: string[];
  updated: string[];

  domains: string[];

  refused: GuardrailRuleRefusal[];
}

const nextRuleOrdinal = (db: Writer, domain: string): number => {
  const row = db
    .query(
      "SELECT COALESCE(MAX(ordinal), -1) AS n FROM guardrail_rules WHERE domain = ?",
    )
    .get(domain) as { n?: number } | null;
  return (row?.n ?? -1) + 1;
};

function ruleRefusalOf(
  db: Writer,
  draft: GuardrailRuleDraft,
  seen: Set<string>,
): string {
  const { rule, expectedVersion } = draft;
  try {
    assertUsableRule(rule, seen);
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }

  const capture = rule.capture ?? "";
  if (capture !== "" && !rule.query.includes(`@${capture}`))
    return `guardrail rule ${rule.id} captures \`${capture}\`, which its query never captures`;

  const row =
    (db
      .query("SELECT * FROM guardrail_rules WHERE id = ?")
      .get(rule.id) as Record<string, unknown> | null) ?? null;
  const existing = row === null ? null : ruleFromRow(row);
  if (row !== null && existing === null)
    return `rule ${rule.id} is a row mu cannot read — the panel names it`;
  if (existing !== null && existing.domain !== rule.domain)
    return `rule id ${rule.id} already belongs to ${existing.domain}; an id names one rule`;
  if (Number(row?.["deleted_at"] ?? 0) !== 0)
    return `rule ${rule.id} was removed from the store, and its id is spent — write a new id`;
  if (existing !== null) {
    if (expectedVersion === undefined)
      return `rule ${rule.id} is at version ${String(existing.version)} — name that version to change it`;
    if (expectedVersion !== existing.version)
      return `rule ${rule.id} moved from version ${String(expectedVersion)} to ${String(existing.version)} — re-read it and re-apply`;
  } else if (expectedVersion !== undefined)
    return `no rule ${rule.id} is in the store, so there is no version ${String(expectedVersion)} to name`;

  const ordinal = draft.ordinal ?? nextRuleOrdinal(db, rule.domain);
  const clash =
    (db
      .query(
        "SELECT id FROM guardrail_rules WHERE domain = ? AND ordinal = ? AND id <> ?",
      )
      .get(rule.domain, ordinal, rule.id) as { id?: string } | null) ?? null;
  if (clash?.id !== undefined)
    return `place ${String(ordinal)} in ${rule.domain} is held by ${clash.id}`;
  return "";
}

export function upsertRules(
  drafts: readonly GuardrailRuleDraft[],
  reason: string,
  sessionId: string | null = null,
  path: string = guardrailsDbPath(),
): GuardrailRuleWrite {
  const refused: GuardrailRuleRefusal[] = [];
  const created: string[] = [];
  const updated: string[] = [];
  const domains: string[] = [];
  const empty: GuardrailRuleWrite = {
    changed: 0,
    error: "",
    created,
    updated,
    domains,
    refused,
  };
  if (drafts.length === 0) return empty;

  const sqlite = openGuardrailsDb(path);
  if (sqlite.db === null) return { ...empty, error: sqlite.error };
  const db = sqlite.db as unknown as Writer;

  try {
    db.run("BEGIN");
    const seen = new Set<string>();
    for (const draft of drafts) {
      const why = ruleRefusalOf(db, draft, seen);
      if (why !== "") refused.push({ id: draft.rule.id, reason: why });
    }
    if (refused.length > 0) {
      db.run("ROLLBACK");
      return empty;
    }

    for (const draft of drafts) {
      const at = Date.now();
      const rule = draft.rule;
      if (
        db
          .query("SELECT 1 AS one FROM guardrail_domains WHERE name = ?")
          .get(rule.domain) === null
      ) {
        db.run(
          "INSERT INTO guardrail_domains (name, armed, created_at, updated_at) VALUES (?, 1, ?, ?)",
          [rule.domain, at, at],
        );
        domains.push(rule.domain);
      }

      const held =
        (db
          .query("SELECT * FROM guardrail_rules WHERE id = ?")
          .get(rule.id) as Record<string, unknown> | null) ?? null;
      const existing = held === null ? null : ruleFromRow(held);
      const ordinal =
        draft.ordinal ?? existing?.ordinal ?? nextRuleOrdinal(db, rule.domain);
      const version = (existing?.version ?? 0) + 1;
      const row = ruleToRow(rule, {
        ordinal,

        armed: existing?.armed ?? true,
        version,
        writeReason: reason,
        createdAt: existing?.createdAt ?? at,
        updatedAt: at,
      });

      if (existing === null) {
        db.run(
          `INSERT INTO guardrail_rules (id, domain, ordinal, language, query, capture, message, filters_json, tools_json, fields_json, armed, version, write_reason, created_at, updated_at, deleted_at)
           VALUES (@id, @domain, @ordinal, @language, @query, @capture, @message, @filters_json, @tools_json, @fields_json, @armed, @version, @write_reason, @created_at, @updated_at, NULL)`,
          row,
        );
        created.push(rule.id);
      } else {
        db.run(
          `UPDATE guardrail_rules
             SET domain = @domain, ordinal = @ordinal, language = @language, query = @query,
                 capture = @capture, message = @message, filters_json = @filters_json,
                 tools_json = @tools_json, fields_json = @fields_json,
                 version = @version, write_reason = @write_reason, updated_at = @updated_at,
                 deleted_at = NULL
           WHERE id = @id`,
          row,
        );
        updated.push(rule.id);
      }

      ruleRevision(db, {
        ruleId: rule.id,
        version,
        action: existing === null ? "create" : "update",
        snapshot: ruleSnapshot(rule, existing?.armed ?? true),
        reason,
        sessionId,
        at,
      });
    }

    db.run("COMMIT");
    return {
      changed: created.length + updated.length,
      error: "",
      created,
      updated,
      domains,
      refused,
    };
  } catch (error) {
    try {
      db.run("ROLLBACK");
    } catch {}
    return {
      ...empty,
      error: error instanceof Error ? error.message : String(error),
    };
  }
}

const fromRow = (row: Record<string, unknown>): GuardrailFixture =>
  fixtureFromRow(row) ?? {
    id: "",
    domain: "",
    event: {},
    expected: { block: false },
  };

const nextOrdinal = (db: Writer, domain: string): number => {
  const row = db
    .query(
      "SELECT COALESCE(MAX(ordinal), -1) AS n FROM guardrail_fixtures WHERE domain = ?",
    )
    .get(domain) as { n?: number } | null;
  return (row?.n ?? -1) + 1;
};

export function upsertFixtures(
  fixtures: readonly GuardrailFixture[],
  reason: string,
  sessionId: string | null = null,
  path: string = guardrailsDbPath(),
): GuardrailWrite {
  return write(path, reason, (db) => {
    let changed = 0;
    for (const fixture of fixtures) {
      const at = Date.now();

      const existing =
        (db
          .query(
            "SELECT version, ordinal FROM guardrail_fixtures WHERE domain = ? AND id = ?",
          )
          .get(fixture.domain ?? "", fixture.id) as {
          version?: number;
          ordinal?: number;
        } | null) ?? null;
      const row = fixtureToRow(fixture, {
        ordinal:
          existing === null
            ? nextOrdinal(db, fixture.domain ?? "")
            : (existing.ordinal ?? 0),
        version: (existing?.version ?? 0) + 1,
        writeReason: reason,

        createdAt: at,
        updatedAt: at,
      });
      if (existing === null)
        db.run(
          `INSERT INTO guardrail_fixtures (id, domain, ordinal, event_type, tool, tool_call_id, input_json, context_json, expect_block, reason_contains, note, version, write_reason, created_at, updated_at)
           VALUES (@id, @domain, @ordinal, @event_type, @tool, @tool_call_id, @input_json, @context_json, @expect_block, @reason_contains, @note, @version, @write_reason, @created_at, @updated_at)`,
          row,
        );
      else
        db.run(
          `UPDATE guardrail_fixtures
             SET event_type = @event_type, tool = @tool, tool_call_id = @tool_call_id,
                 input_json = @input_json, context_json = @context_json,
                 expect_block = @expect_block, reason_contains = @reason_contains, note = @note,
                 version = @version, write_reason = @write_reason, updated_at = @updated_at,
                 deleted_at = NULL
           WHERE domain = @domain AND id = @id`,
          row,
        );
      db.run(
        `INSERT INTO guardrail_fixture_revisions (domain, fixture_id, version, action, snapshot_json, write_reason, session_id, created_at)
         VALUES (?, ?, ?, 'write', ?, ?, ?, ?)`,
        [
          fixture.domain ?? "",
          fixture.id,
          (existing?.version ?? 0) + 1,
          fixtureSnapshot(fixture),
          reason,
          sessionId,
          at,
        ],
      );
      changed += 1;
    }
    return changed;
  });
}

export function deleteFixtures(
  domain: string,
  ids: readonly string[],
  reason: string,
  sessionId: string | null = null,
  path: string = guardrailsDbPath(),
): GuardrailWrite {
  return write(path, reason, (db) => {
    let changed = 0;
    for (const id of ids) {
      const at = Date.now();
      const row =
        (db
          .query("SELECT * FROM guardrail_fixtures WHERE domain = ? AND id = ?")
          .get(domain, id) as Record<string, unknown> | null) ?? null;
      if (row === null) continue;
      const version = Number(row.version ?? 1) + 1;

      db.run(
        "UPDATE guardrail_fixtures SET version = ?, write_reason = ?, updated_at = ?, deleted_at = ? WHERE domain = ? AND id = ?",
        [version, reason, at, at, domain, id],
      );
      db.run(
        `INSERT INTO guardrail_fixture_revisions (domain, fixture_id, version, action, snapshot_json, write_reason, session_id, created_at)
         VALUES (?, ?, ?, 'delete', ?, ?, ?, ?)`,
        [
          domain,
          id,
          version,
          fixtureSnapshot(fromRow(row)),
          reason,
          sessionId,
          at,
        ],
      );
      changed += 1;
    }
    return changed;
  });
}
