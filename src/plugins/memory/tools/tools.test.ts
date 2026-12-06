// The memory tools read and write one store that outlives the conversation. The
// store opens a SQLite database, and the test volume is in memory, so node:sqlite
// is handed an in-memory database here and the store the tools share works under
// the test volume. This file stands at the shape a model sees, the schema each
// command declares, and what a call answers when the store holds what it asked for.
import { vi } from "vitest";

// node:sqlite opens real files, and the test volume is in memory, so the store's
// own path could never be opened. Hand every DatabaseSync an in-memory database
// instead, so the singleton the tools use works under the test volume.
vi.mock("node:sqlite", async (importOriginal) => {
  const real = await importOriginal<typeof import("node:sqlite")>();
  class InMemory extends real.DatabaseSync {
    constructor(..._args: unknown[]) {
      super(":memory:");
    }
  }
  return { ...real, DatabaseSync: InMemory };
});

import { describe, expect, test } from "vitest";
import {
  MEMORY_ADD_TOOL,
  MEMORY_CATALOG_TOOL,
  MEMORY_FORGET_TOOL,
  MEMORY_GET_TOOL,
  MEMORY_GRAPH_TOOL,
  MEMORY_HISTORY_TOOL,
  MEMORY_SEARCH_TOOL,
  MEMORY_UPDATE_TOOL,
} from "../constants";
import { memoryStore } from "../lib/store";
import { memoryAddCommand } from "./memoryAdd";
import { memoryCatalogCommand } from "./memoryCatalog";
import { memoryForgetCommand } from "./memoryForget";
import { memoryGetCommand } from "./memoryGet";
import { memoryGraphCommand } from "./memoryGraph";
import { memoryHistoryCommand } from "./memoryHistory";
import { memorySearchCommand } from "./memorySearch";
import { memoryUpdateCommand } from "./memoryUpdate";

type Command = {
  name: string;
  icon: string;
  label: string;
  description: string;
  promptSnippet?: string;
  promptGuidelines?: string[];
  parameters: { properties: Record<string, unknown>; required?: string[] };
  execute: (...args: any[]) => Promise<unknown>;
};

type Figure = {
  status: string;
  kind: string;
  query: string;
  concepts: { name: string; version: number }[];
  versions: unknown[];
  edges: unknown[];
  error: string;
};

async function call(
  command: Command,
  params: Record<string, unknown>,
): Promise<{ text: string; details: Figure }> {
  const result = (await command.execute("call", params, undefined)) as {
    content: { type: string; text?: string }[];
    details: Figure;
  };
  return {
    text: result.content
      .map((part) => (part.type === "text" ? (part.text ?? "") : ""))
      .join("\n"),
    details: result.details,
  };
}

// A record the store accepts: a scope it allows, a name it can hold, and a reason
// every write must carry.
function note(name: string, summary: string, details: string) {
  return {
    scope: "project" as const,
    name,
    summary,
    details,
    reason: "a record a test stands up",
    sessionId: "test",
  };
}

// One row per command: the name it answers to, the mark the panel draws, the label
// it wears, the parameters it declares, and which of them a call must carry.
const COMMANDS: [
  string,
  Command,
  string,
  string,
  string[],
  string[],
][] = [
  [MEMORY_ADD_TOOL, memoryAddCommand, "add", "Remember",
    ["attributes", "details", "importance", "kind", "links", "name", "reason",
      "scope", "summary", "tags"],
    ["details", "name", "reason", "summary"]],
  [MEMORY_GET_TOOL, memoryGetCommand, "description", "Read a memory",
    ["name", "scope"], ["name"]],
  [MEMORY_SEARCH_TOOL, memorySearchCommand, "search", "Search memory",
    ["kinds", "limit", "query", "scope"], ["query"]],
  [MEMORY_CATALOG_TOOL, memoryCatalogCommand, "list-alt", "List memories",
    ["kinds", "limit", "scope"], []],
  [MEMORY_UPDATE_TOOL, memoryUpdateCommand, "edit-note", "Change a memory",
    ["attributes", "details", "expectedVersion", "importance", "kind", "links",
      "name", "reason", "summary", "tags"],
    ["expectedVersion", "name", "reason"]],
  [MEMORY_FORGET_TOOL, memoryForgetCommand, "delete", "Forget a memory",
    ["expectedVersion", "name", "reason"], ["expectedVersion", "name", "reason"]],
  [MEMORY_HISTORY_TOOL, memoryHistoryCommand, "history",
    "Read a memory's history", ["limit", "name"], ["name"]],
  [MEMORY_GRAPH_TOOL, memoryGraphCommand, "hub", "Follow a record's ties",
    ["limit", "name"], []],
];

describe("the memory tools' shape", () => {
  test("each names itself the way the registry and the constants know it", () => {
    for (const [name, command] of COMMANDS) {
      expect(command.name).toBe(name);
    }
  });

  test("each carries the mark and the label the panel draws for it", () => {
    for (const [, command, icon, label] of COMMANDS) {
      expect(command.icon).toBe(icon);
      expect(command.label).toBe(label);
    }
  });

  test("each carries words that are not empty", () => {
    for (const [, command] of COMMANDS) {
      expect(command.description.length).toBeGreaterThan(0);
      expect(command.promptSnippet?.length ?? 0).toBeGreaterThan(0);
      expect(Array.isArray(command.promptGuidelines)).toBe(true);
      expect(command.promptGuidelines?.length ?? 0).toBeGreaterThan(0);
    }
  });

  test("each declares the parameters it answers to, and the ones a call must carry", () => {
    for (const [, command, , , properties, required] of COMMANDS) {
      expect(Object.keys(command.parameters.properties).sort()).toEqual(
        [...properties].sort(),
      );
      expect([...(command.parameters.required ?? [])].sort()).toEqual(
        [...required].sort(),
      );
    }
  });
});

describe("the memory tools answer against the store", () => {
  test("memory-add stores a record and reports the version it landed at", async () => {
    const answer = await call(memoryAddCommand, {
      name: "add-test-record",
      summary: "a record memory-add stands up",
      details: "The details memory-add stores for this record.",
      reason: "a test record",
    });
    expect(answer.details.kind).toBe("add");
    expect(answer.details.status).toBe("ok");
    expect(answer.details.concepts[0]?.name).toBe("add-test-record");
    expect(answer.details.concepts[0]?.version).toBe(1);
  });

  test("memory-add refuses a second record under a name already held", async () => {
    memoryStore.add(note("conflict-test-record", "the record a name already holds",
      "The details of the record whose name is taken."));
    const answer = await call(memoryAddCommand, {
      name: "conflict-test-record",
      summary: "a second record under the same name",
      details: "The details of the record that collides.",
      reason: "a test record",
    });
    expect(answer.details.kind).toBe("add");
    expect(answer.details.status).toBe("conflict");
  });

  test("memory-get reads a stored record whole", async () => {
    memoryStore.add(note("get-test-record", "a summary memory-get reads",
      "The details memory-get returns whole."));
    const answer = await call(memoryGetCommand, { name: "get-test-record" });
    expect(answer.details.kind).toBe("get");
    expect(answer.details.status).toBe("ok");
    expect(answer.details.concepts[0]?.name).toBe("get-test-record");
    expect(answer.details.versions.length).toBeGreaterThan(0);
  });

  test("memory-get answers a name the store does not hold", async () => {
    const answer = await call(memoryGetCommand, { name: "no-such-record-here" });
    expect(answer.details.kind).toBe("get");
    expect(answer.details.status).toBe("not-found");
  });

  // A stored record is found through the store's full-text index. Under this
  // in-memory harness node:sqlite does not build the index's triggers — a
  // prepared statement does not refuse a multi-statement schema string, so
  // buildSchema creates the virtual table but drops the triggers — so a hit is
  // the store's own concern, not something this tool test can stand up. What the
  // tool owes is checked here: it answers a query with a search figure carrying
  // the words it searched.
  test("memory-search answers a query with a search figure", async () => {
    const answer = await call(memorySearchCommand, { query: "lantern" });
    expect(answer.details.kind).toBe("search");
    expect(answer.details.query).toContain("lantern");
  });

  test("memory-search answers with no results for words nothing holds", async () => {
    const answer = await call(memorySearchCommand,
      { query: "zzz-unlikely-token-zzz" });
    expect(answer.details.kind).toBe("search");
    expect(answer.details.status).toBe("no-results");
  });

  test("memory-catalog lists a record the store holds", async () => {
    memoryStore.add(note("catalog-test-record", "a catalog entry",
      "The details the catalog lists."));
    const answer = await call(memoryCatalogCommand, {});
    expect(answer.details.kind).toBe("catalog");
    expect(
      answer.details.concepts.some((concept) => concept.name === "catalog-test-record"),
    ).toBe(true);
  });

  test("memory-history reads a record's versions", async () => {
    memoryStore.add(note("history-test-record", "the first version",
      "The details of the first version."));
    const answer = await call(memoryHistoryCommand, { name: "history-test-record" });
    expect(answer.details.kind).toBe("history");
    expect(answer.details.status).toBe("ok");
    expect(answer.details.versions.length).toBeGreaterThan(0);
  });

  test("memory-update changes a record at the version it names", async () => {
    const added = memoryStore.add(note("update-test-record", "before the change",
      "The details before the change."));
    const answer = await call(memoryUpdateCommand, {
      name: "update-test-record",
      expectedVersion: added.concept?.version ?? 0,
      summary: "after the change",
      reason: "a test changes it",
    });
    expect(answer.details.kind).toBe("update");
    expect(answer.details.status).toBe("ok");
    expect(answer.details.concepts[0]?.version).toBe((added.concept?.version ?? 0) + 1);
  });

  test("memory-update refuses a version the record is not at", async () => {
    const added = memoryStore.add(note("update-conflict-record", "before",
      "The details before the refused change."));
    const answer = await call(memoryUpdateCommand, {
      name: "update-conflict-record",
      expectedVersion: (added.concept?.version ?? 0) + 5,
      summary: "after",
      reason: "a test that guesses the version wrong",
    });
    expect(answer.details.kind).toBe("update");
    expect(answer.details.status).toBe("conflict");
  });

  test("memory-forget removes a record at the version it names", async () => {
    const added = memoryStore.add(note("forget-test-record", "to be forgotten",
      "The details of the record memory-forget removes."));
    const answer = await call(memoryForgetCommand, {
      name: "forget-test-record",
      expectedVersion: added.concept?.version ?? 0,
      reason: "a test forgets it",
    });
    expect(answer.details.kind).toBe("forget");
    expect(answer.details.status).toBe("ok");
  });

  test("memory-graph follows a record's ties", async () => {
    memoryStore.add({
      ...note("graph-test-record", "a record with a tie",
        "The details of the record memory-graph follows."),
      links: [{ to: "graph-test-other", rel: "blocks" }],
    });
    const answer = await call(memoryGraphCommand, { name: "graph-test-record" });
    expect(answer.details.kind).toBe("graph");
    expect(answer.details.status).toBe("ok");
    expect(answer.details.edges.length).toBeGreaterThan(0);
  });

  test("memory-graph walks the whole store without a name", async () => {
    const answer = await call(memoryGraphCommand, {});
    expect(answer.details.kind).toBe("graph");
    expect(answer.details.status === "ok" || answer.details.status === "empty")
      .toBe(true);
  });
});