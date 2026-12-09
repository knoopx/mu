import { memoryDatabase, releaseMemoryDatabase } from "../../../../test/disk";
import { afterEach, describe, expect, test } from "vitest";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { MemoryStore } from "./store";
import { revisionRowsOf } from "./revisions";
import { recordChangeOf } from "./diff";

// The sqlite engine is native and reads the machine's disk, so the database
// stands on the machine's temp disk; it is taken away after every test, so
// each one starts with rows nobody wrote.
afterEach(() => releaseMemoryDatabase("mu-memory-memory"));

const scratch = (): MemoryStore =>
  new MemoryStore({
    db: memoryDatabase("mu-memory-memory"),
    projectId: "/work/shop",
  });

function storeWithHistory(): MemoryStore {
  const store = scratch();
  store.add({
    scope: "project",
    name: "key-rotation",
    kind: "procedure",
    summary: "rotate the deploy keys every quarter",
    details: "Run `ops rotate-keys`.\nThe runner restarts after.",
    tags: ["deploy"],
    reason: "learned from the outage post-mortem",
    sessionId: "sess-1",
  });
  store.update({
    name: "key-rotation",
    expectedVersion: 1,
    details: "Run `ops rotate-keys --staging`.\nThe runner restarts after.",
    reason: "the flag is what the post-mortem missed",
    sessionId: "sess-2",
  });
  return store;
}

describe("a record's versions", () => {
  test("every write leaves a version, newest first, each with the text it wrote", () => {
    const revisions = storeWithHistory().revisions("key-rotation");

    expect(revisions.map((row) => row.version)).toEqual([2, 1]);
    expect(revisions.map((row) => row.action)).toEqual(["update", "create"]);

    expect(revisions[0]?.snapshot?.details).toContain("rotate-keys --staging");
    expect(revisions[1]?.snapshot?.details).toContain("Run `ops rotate-keys`.");
  });

  test("the snapshot keeps the fields a record is made of, not only its prose", () => {
    const created = storeWithHistory().revisions("key-rotation")[1];

    expect(created?.snapshot?.name).toBe("key-rotation");
    expect(created?.snapshot?.kind).toBe("procedure");
    expect(created?.snapshot?.scope).toBe("project");
    expect(created?.snapshot?.projectId).toBe("/work/shop");
    expect(created?.snapshot?.tags).toEqual(["deploy"]);
    expect(created?.snapshot?.summary).toBe(
      "rotate the deploy keys every quarter",
    );
  });

  test("the session that spent the version is read off the row", () => {
    const revisions = storeWithHistory().revisions("key-rotation");

    expect(revisions.map((row) => row.sessionId)).toEqual(["sess-2", "sess-1"]);
  });

  test("the edit between two versions is the line the reason named", () => {
    const revisions = storeWithHistory().revisions("key-rotation");
    const created = revisions[1]?.snapshot;
    const edited = revisions[0]?.snapshot;
    if (!created || !edited)
      throw new Error("the store wrote no snapshot to measure against");

    const change = recordChangeOf(created, edited);

    expect(change.unchanged).toBe(false);
    expect(change.added).toBe(1);
    expect(change.removed).toBe(1);
    expect(change.patch).toContain("-Run `ops rotate-keys`.");
    expect(change.patch).toContain("+Run `ops rotate-keys --staging`.");
  });

  test("the rows say what each version was, and count the record's past", () => {
    const rows = revisionRowsOf(storeWithHistory().revisions("key-rotation"));

    expect(rows.map((row) => row.label)).toEqual([
      "v2 · changed",
      "v1 · written",
    ]);
    expect(rows.map((row) => row.readable)).toEqual([true, true]);
    expect(rows[0]?.reason).toBe("the flag is what the post-mortem missed");
  });

  test("a name nobody knows answers no versions, and does not answer a blank record", () => {
    expect(storeWithHistory().revisions("never-written")).toEqual([]);
  });
});
