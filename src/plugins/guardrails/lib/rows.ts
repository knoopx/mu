import type { SqlRow } from "../../core/lib/utils/sql";
import type {
  GuardrailDomain,
  GuardrailFilter,
  GuardrailFixture,
  GuardrailLanguage,
  GuardrailRule,
  StoredGuardrailFixture,
  StoredGuardrailRule,
} from "../types";

const text = (row: SqlRow, key: string): string => {
  const value = row[key];
  return typeof value === "string" ? value : "";
};

const number = (row: SqlRow, key: string, fallback: number): number => {
  const value = row[key];
  return typeof value === "number" ? value : fallback;
};

const armed = (row: SqlRow, key: string): boolean => row[key] !== 0;

const listOf = (json: string): string[] => {
  try {
    const parsed: unknown = JSON.parse(json);
    return Array.isArray(parsed)
      ? parsed.filter((item): item is string => typeof item === "string")
      : [];
  } catch {
    return [];
  }
};

const filtersOf = (json: string): GuardrailFilter[] => {
  try {
    const parsed: unknown = JSON.parse(json);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item) => typeof item === "object" && item !== null)
      .map((item) => item as Record<string, unknown>)
      .filter((item) => typeof item["regex"] === "string")
      .map((item) => ({
        regex: String(item["regex"]),
        ...(typeof item["capture"] === "string"
          ? { capture: item["capture"] }
          : {}),
        ...(typeof item["flags"] === "string" ? { flags: item["flags"] } : {}),
        ...(item["not"] === true ? { not: true } : {}),
      }));
  } catch {
    return [];
  }
};

const recordOf = (json: string): Record<string, unknown> => {
  try {
    const parsed: unknown = JSON.parse(json);
    return typeof parsed === "object" &&
      parsed !== null &&
      !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
};

const listOfJson = (values: readonly string[]): string =>
  JSON.stringify(values);

export const filterShapeOf = (filter: {
  regex: string;
  capture?: string | null;
  flags?: string | null;
  not?: boolean | null;
}): GuardrailFilter => ({
  regex: filter.regex,
  ...(filter.capture === undefined || filter.capture === null
    ? {}
    : { capture: filter.capture }),
  ...(filter.flags === undefined || filter.flags === null
    ? {}
    : { flags: filter.flags }),
  ...(filter.not === true ? { not: true } : {}),
});

const filtersJson = (filters: readonly GuardrailFilter[] | undefined): string =>
  JSON.stringify((filters ?? []).map(filterShapeOf));

interface RowAudit {
  version: number;
  writeReason: string;
  createdAt: number;
  updatedAt: number;
  deletedAt?: number | null;
}

const auditFromRow = (row: SqlRow) => ({
  version: number(row, "version", 1),
  writeReason: text(row, "write_reason"),
  createdAt: number(row, "created_at", 0),
  updatedAt: number(row, "updated_at", 0),
  deletedAt: typeof row["deleted_at"] === "number" ? row["deleted_at"] : null,
});

const auditToRow = (meta: RowAudit) => ({
  version: meta.version,
  write_reason: meta.writeReason,
  created_at: meta.createdAt,
  updated_at: meta.updatedAt,
  deleted_at: meta.deletedAt ?? null,
});

export function ruleFromRow(row: SqlRow): StoredGuardrailRule | null {
  const id = text(row, "id");
  const domain = text(row, "domain");
  const query = text(row, "query");
  const message = text(row, "message");
  if (id === "" || domain === "" || query === "" || message === "") return null;
  const tools = listOf(text(row, "tools_json"));
  const fields = listOf(text(row, "fields_json"));
  const capture = text(row, "capture");
  return {
    id,
    domain,
    language: (text(row, "language") || "bash") as GuardrailLanguage,
    query,
    message,
    capture: capture === "" ? undefined : capture,
    filters: filtersOf(text(row, "filters_json")),
    ...(tools.length === 0 ? {} : { tools }),
    ...(fields.length === 0 ? {} : { fields }),
    ordinal: number(row, "ordinal", 0),
    armed: armed(row, "armed"),
    ...auditFromRow(row),
  };
}

export function ruleToRow(
  rule: GuardrailRule,
  meta: {
    ordinal: number;
    armed: boolean;
    version: number;
    writeReason: string;
    createdAt: number;
    updatedAt: number;
    deletedAt?: number | null;
  },
): SqlRow {
  return {
    id: rule.id,
    domain: rule.domain,
    ordinal: meta.ordinal,
    language: rule.language,
    query: rule.query,
    capture: rule.capture ?? "",
    message: rule.message,
    filters_json: filtersJson(rule.filters),
    tools_json: listOfJson(rule.tools ?? []),
    fields_json: listOfJson(rule.fields ?? []),
    armed: meta.armed ? 1 : 0,
    ...auditToRow(meta),
  };
}

export const ruleSnapshot = (rule: GuardrailRule, armed: boolean): string =>
  JSON.stringify({ ...rule, armed });

export function domainFromRow(row: SqlRow): GuardrailDomain | null {
  const name = text(row, "name");
  if (name === "") return null;
  return { name, armed: armed(row, "armed") };
}

export function fixtureFromRow(row: SqlRow): StoredGuardrailFixture | null {
  const id = text(row, "id");
  const domain = text(row, "domain");
  if (id === "" || domain === "") return null;
  const reason = text(row, "reason_contains");
  const note = text(row, "note");
  const toolCallId = text(row, "tool_call_id");
  return {
    id,
    domain,
    ordinal: number(row, "ordinal", 0),
    event: {
      type: text(row, "event_type") || "tool_call",
      toolName: text(row, "tool") || "bash",
      ...(toolCallId === "" ? {} : { toolCallId }),
      input: recordOf(text(row, "input_json")),
    },
    ...(Object.keys(recordOf(text(row, "context_json"))).length === 0
      ? {}
      : { context: recordOf(text(row, "context_json")) }),
    expected: {
      block: row["expect_block"] === 1,
      ...(reason === "" ? {} : { reason_contains: reason }),
      ...(note === "" ? {} : { note }),
    },
    ...auditFromRow(row),
  };
}

export function fixtureToRow(
  fixture: GuardrailFixture,
  meta: {
    ordinal: number;
    version: number;
    writeReason: string;
    createdAt: number;
    updatedAt: number;
    deletedAt?: number | null;
  },
): SqlRow {
  return {
    id: fixture.id,
    domain: fixture.domain ?? "",
    ordinal: meta.ordinal,
    event_type: fixture.event.type ?? "tool_call",
    tool: fixture.event.toolName ?? "bash",
    tool_call_id: fixture.event.toolCallId ?? null,
    input_json: JSON.stringify(fixture.event.input ?? {}),
    context_json: JSON.stringify(fixture.context ?? {}),
    expect_block: fixture.expected.block ? 1 : 0,
    reason_contains: fixture.expected.reason_contains ?? null,
    note: fixture.expected.note ?? null,
    ...auditToRow(meta),
  };
}

export const fixtureSnapshot = (fixture: GuardrailFixture): string =>
  JSON.stringify(fixture);
