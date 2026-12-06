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
import { memoryStore } from "../lib/store";
import { memoryAddCommand } from "./memoryAdd";

describe("probe", () => {
  test("the store loads and a write lands", () => {
    const outcome = memoryStore.add({
      scope: "project",
      name: "probe-record",
      summary: "a probe",
      details: "a probe record to see if the store works under the test volume",
      reason: "probing",
      sessionId: "probe",
    });
    console.log("OUTCOME", JSON.stringify(outcome, null, 2));
    expect(outcome.status).toBe("ok");
  });

  test("the add command runs", async () => {
    const execute = (memoryAddCommand as {
      execute: (...args: unknown[]) => Promise<unknown>;
    }).execute;
    const result = (await execute(
      "call",
      {
        name: "probe-command",
        summary: "a probe",
        details: "a probe record run through the command",
        reason: "probing",
      },
      undefined,
      undefined,
      {},
    )) as { details: { status: string; error: string } };
    console.log("DETAILS", JSON.stringify(result.details, null, 2));
    expect(result.details.status).toBe("ok");
  });
});