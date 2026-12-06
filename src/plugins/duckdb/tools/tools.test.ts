// The DuckDB tool is one command that runs SQL as written. The engine beneath it
// and the answer-shaping above it are tested beside themselves; this file stands at
// the command — the shape a model sees, the refusal that answers before the engine
// is asked for a statement it cannot run, and the wiring that turns a query figure
// into the text and details the model is handed.
import { describe, expect, test } from "vitest";
import {
  DUCKDB_COMMAND,
  DUCKDB_LABEL,
  DUCKDB_TOOLS,
  DEFAULT_ROW_LIMIT,
  MAX_ROW_LIMIT,
  MAX_SQL_CHARS,
} from "../constants";
import { duckdbCommand } from "./duckdb";

async function call(
  command: unknown,
  params: Record<string, unknown>,
): Promise<{ text: string; details: Record<string, unknown> }> {
  const result = (await (
    command as { execute: (...args: unknown[]) => Promise<unknown> }
  ).execute("call", params, undefined)) as {
    content: { type: string; text?: string }[];
    details: unknown;
  };
  return {
    text: result.content
      .map((part) => (part.type === "text" ? (part.text ?? "") : ""))
      .join("\n"),
    details: result.details as Record<string, unknown>,
  };
}

describe("the duckdb command's shape", () => {
  test("it names itself the way the registry and the constants know it", () => {
    expect(DUCKDB_TOOLS).toEqual([DUCKDB_COMMAND]);
    expect(duckdbCommand.name).toBe(DUCKDB_COMMAND);
    expect(duckdbCommand.icon).toBe("database");
    expect(duckdbCommand.label).toBe(DUCKDB_LABEL);
  });

  test("it carries words that are not empty, and runs one statement at a time", () => {
    expect(duckdbCommand.description.length).toBeGreaterThan(0);
    expect(duckdbCommand.promptSnippet?.length ?? 0).toBeGreaterThan(0);
    expect(Array.isArray(duckdbCommand.promptGuidelines)).toBe(true);
    expect(duckdbCommand.promptGuidelines?.length ?? 0).toBeGreaterThan(0);
    expect(duckdbCommand.executionMode).toBe("sequential");
  });

  test("it wants SQL and allows a row limit", () => {
    const schema = duckdbCommand.parameters as unknown as {
      properties: Record<string, Record<string, unknown>>;
      required: string[];
    };
    expect(schema.required).toEqual(["sql"]);
    expect(schema.properties.sql?.minLength).toBe(1);
    expect(schema.properties.sql?.maxLength).toBe(MAX_SQL_CHARS);
    expect(schema.properties.max_rows).toBeDefined();
    expect(schema.properties.max_rows?.minimum).toBe(1);
    expect(schema.properties.max_rows?.maximum).toBe(MAX_ROW_LIMIT);
    expect(DEFAULT_ROW_LIMIT).toBe(50);
  });
});

describe("the duckdb command refuses before it asks the engine", () => {
  test("it answers a statement with nothing in it", async () => {
    const answer = await call(duckdbCommand, { sql: "   " });
    expect(answer.details.status).toBe("failed");
    expect(answer.details.error).toBe("no statement was given");
    expect(answer.text).toContain("no statement was given");
  });

  test("it answers a statement past the length one may write", async () => {
    const answer = await call(duckdbCommand, {
      sql: "select ".concat("x".repeat(MAX_SQL_CHARS)),
    });
    expect(answer.details.status).toBe("failed");
    expect(String(answer.details.error)).toContain(
      `a statement is at most ${String(MAX_SQL_CHARS)} characters`,
    );
  });
});

describe("the duckdb command end to end", () => {
  test("it runs a statement and hands back the rows and the answer", async () => {
    const answer = await call(duckdbCommand, { sql: "select 1 as one" });
    expect(answer.details.status).toBe("ok");
    expect(answer.details.rows).toEqual([["1"]]);
    const columns = answer.details.columns as { name: string }[];
    expect(columns.map((column) => column.name)).toEqual(["one"]);
    expect(answer.text).toContain("one");
  });

  test("it answers a statement that matched nothing as empty, with a way forward", async () => {
    const answer = await call(duckdbCommand, {
      sql: "select * from range(0)",
    });
    expect(answer.details.status).toBe("empty");
    expect(answer.text).toContain("matched nothing");
  });
});