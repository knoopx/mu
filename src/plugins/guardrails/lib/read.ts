import { rowsOf } from "../../core/lib/utils/sql";
import { guardrailsDbPath, openGuardrailsDb } from "./db";
import { domainFromRow, fixtureFromRow, ruleFromRow } from "./rows";
import type {
  GuardrailDomain,
  GuardrailRuleRevision,
  StoredGuardrailFixture,
  StoredGuardrailRule,
} from "../types";

export interface GuardrailStoreRead {
  error: string;
  domains: GuardrailDomain[];
  rules: StoredGuardrailRule[];
  fixtures: StoredGuardrailFixture[];

  refused: number;
}

const EMPTY: GuardrailStoreRead = {
  error: "",
  domains: [],
  rules: [],
  fixtures: [],
  refused: 0,
};

const countOf = (
  rows: readonly unknown[],
  mapped: readonly unknown[],
): number => rows.length - mapped.length;

export function readGuardrailStore(
  path: string = guardrailsDbPath(),
): GuardrailStoreRead {
  const sqlite = openGuardrailsDb(path);
  if (sqlite.db === null) return { ...EMPTY, error: sqlite.error };
  const db = sqlite.db;

  const domainRows = rowsOf(
    db,
    "SELECT * FROM guardrail_domains ORDER BY name",
  );
  const ruleRows = rowsOf(
    db,
    "SELECT * FROM guardrail_rules WHERE deleted_at IS NULL ORDER BY domain, ordinal",
  );
  const fixtureRows = rowsOf(
    db,
    "SELECT * FROM guardrail_fixtures WHERE deleted_at IS NULL ORDER BY domain, ordinal",
  );

  const domains = domainRows
    .map(domainFromRow)
    .filter((row): row is NonNullable<typeof row> => row !== null);
  const rules = ruleRows
    .map(ruleFromRow)
    .filter((row): row is NonNullable<typeof row> => row !== null);
  const fixtures = fixtureRows
    .map(fixtureFromRow)
    .filter((row): row is NonNullable<typeof row> => row !== null);

  return {
    error: "",
    domains,
    rules,
    fixtures,
    refused:
      countOf(domainRows, domains) +
      countOf(ruleRows, rules) +
      countOf(fixtureRows, fixtures),
  };
}

export function ruleRevisionsOf(
  ruleId: string,
  limit = 20,
  path: string = guardrailsDbPath(),
): { error: string; revisions: GuardrailRuleRevision[] } {
  const sqlite = openGuardrailsDb(path);
  if (sqlite.db === null) return { error: sqlite.error, revisions: [] };
  const rows = rowsOf(
    sqlite.db,
    "SELECT rule_id, version, action, snapshot_json, write_reason, session_id, created_at FROM guardrail_rule_revisions WHERE rule_id = ? ORDER BY version DESC LIMIT ?",
    [ruleId, limit],
  );
  return {
    error: "",
    revisions: rows.map((row) => {
      const snapshot = row["snapshot_json"];
      let message = "";
      try {
        const parsed: unknown = JSON.parse(String(snapshot ?? ""));
        if (typeof parsed === "object" && parsed !== null)
          message =
            typeof (parsed as Record<string, unknown>)["message"] === "string"
              ? String((parsed as Record<string, unknown>)["message"])
              : "";
      } catch {
        message = "";
      }
      return {
        ruleId: String(row["rule_id"] ?? ""),
        version: Number(row["version"] ?? 0),
        action: String(
          row["action"] ?? "update",
        ) as GuardrailRuleRevision["action"],
        writeReason: String(row["write_reason"] ?? ""),
        sessionId: String(row["session_id"] ?? ""),
        createdAt: Number(row["created_at"] ?? 0),
        ...(message === "" ? {} : { message }),
      } satisfies GuardrailRuleRevision & { message?: string };
    }),
  };
}

export function suitesOf(
  fixtures: readonly StoredGuardrailFixture[],
  domain: string | null = null,
): Map<string, StoredGuardrailFixture[]> {
  const suites = new Map<string, StoredGuardrailFixture[]>();
  for (const fixture of fixtures) {
    const name = fixture.domain ?? "";
    if (name === "") continue;
    if (domain !== null && name !== domain) continue;
    const list = suites.get(name) ?? [];
    list.push(fixture);
    suites.set(name, list);
  }
  return suites;
}
