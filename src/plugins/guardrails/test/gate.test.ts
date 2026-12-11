import { afterAll, expect, test } from "bun:test";
import { join } from "node:path";

import { MACHINE_TMP, shippedDisk } from "../../../../test/disk";

import { programsOf, programKey } from "../lib/externalCommands";
import {
  choiceOfLabel,
  clearGateEntry,
  decideOnce,
  decisionFor,
  gateEntries,
  gateQuestionOf,
  keepGateEntry,
} from "../lib/gate";

// The person gate, in both halves: the six words it asks with, the decisions it
// keeps, and the programs it reads out of a pipeline. The rows go to a database
// under the machine's temp directory — the sqlite engine is native and reads the
// machine's disk, and the volume is no sight it has — never to the store the
// person is using.
const path = join(MACHINE_TMP, `mu-gate-test-${String(Date.now())}.db`);

afterAll(() => {
  for (const suffix of ["", "-wal", "-shm"]) {
    try {
      shippedDisk().rmSync(path + suffix, { force: true });
    } catch {}
  }
});

test("the gate asks allow and block at three lengths", () => {
  const question = gateQuestionOf(
    "Run bun?",
    "A pipeline asked mu to start it.",
    "It reads and writes this machine.",
  );
  expect(question.options.map((option) => option.label)).toEqual([
    "Allow this time",
    "Allow this session",
    "Allow permanently",
    "Block this time",
    "Block this session",
    "Block permanently",
  ]);
  expect(choiceOfLabel("Block this session")).toEqual({
    action: "block",
    scope: "session",
  });
  expect(choiceOfLabel("sounds fine")).toBeNull();
});

test("a this-time answer is spent by one decision and holds no row", () => {
  const key = programKey("sleep");
  decideOnce(key, "allow");
  expect(decisionFor(key, "", "session-a", path)).toEqual({
    action: "allow",
    scope: "once",
  });
  expect(decisionFor(key, "", "session-a", path)).toBeNull();
  expect(gateEntries(path).some((entry) => entry.key === key)).toBe(false);
});

test("a written decision is read back and cleared", () => {
  const key = programKey("bun");
  expect(
    keepGateEntry(
      {
        key,
        action: "allow",
        scope: "permanently",
        pattern: "",
        flags: "",
        reversed: 0,
        label: "^bun",
        writeReason: "written by the gate test",
        sessionId: "",
      },
      path,
    ),
  ).toBe("");
  expect(decisionFor(key, "", "session-a", path)).toEqual({
    action: "allow",
    scope: "permanently",
  });
  expect(gateEntries(path).map((entry) => entry.key)).toEqual([key]);
  expect(clearGateEntry(key, "", path)).toBe("");
  expect(decisionFor(key, "", "session-a", path)).toBeNull();
});

test("a session decision answers only for its own session", () => {
  const key = programKey("tsc");
  keepGateEntry(
    {
      key,
      action: "block",
      scope: "session",
      pattern: "",
      flags: "",
      reversed: 0,
      label: "^tsc",
      writeReason: "written by the gate test",
      sessionId: "session-a",
    },
    path,
  );
  expect(decisionFor(key, "", "session-a", path)).toEqual({
    action: "block",
    scope: "session",
  });
  expect(decisionFor(key, "", "session-b", path)).toBeNull();
});

test("the programs a pipeline starts, and no program where a caret is a word", async () => {
  const started = async (snippet: string) =>
    (await programsOf(snippet)).map((call) => call.program);
  expect(await started("^bun run typecheck | lines | first 5")).toEqual([
    "bun",
  ]);
  expect(await started("open x.json | ^jq .name")).toEqual(["jq"]);
  // One entry per start: a clearance is spent by one start, so the gate has to
  // know how many there are.
  expect(await started("^git add -A; ^git commit -m msg")).toEqual([
    "git",
    "git",
  ]);
  expect(
    await started('[{n: "^bun"}] | where { |r| $r.n | str contains "^" }'),
  ).toEqual([]);
  expect(await started("ls | where { |f| $f.size > 10 }")).toEqual([]);
});

test("a breaker between two programs is read as two starts", async () => {
  const started = async (snippet: string) =>
    (await programsOf(snippet)).map((call) => call.program);
  expect(
    await started("^/run/current-system/sw/bin/systemctl --user restart basalt && ^/home/x/tela render"),
  ).toEqual([
    "/run/current-system/sw/bin/systemctl",
    "/home/x/tela",
  ]);
});

// The gate clears a call by noting one clearance per start. A snippet that
// starts the same program twice is asked about it once, and both starts are
// cleared — the second start is not refused as a program nobody answered for.
test("a call that starts one program twice is asked once and cleared twice", async () => {
  const { askStore } = await import("../../interaction/lib/store");
  const { gateExternalPrograms } = await import("../lib/externalCommands");
  const { takeGuardRelease } = await import(
    "../../core/nu/lib/guardRelease"
  );

  const program = `mu-gate-twice-${String(Date.now())}`;
  const release = askStore.mountUi();
  const asked: string[] = [];
  const pump = setInterval(() => {
    const request = askStore.getSnapshot().request;
    if (request === null) return;
    const question = request.question;
    asked.push(question.question);
    askStore.answer({
      kind: "selection",
      selections: [question.options[0].label],
    });
  }, 1);

  try {
    const verdict = await gateExternalPrograms(
      `^${program} one; ^${program} two`,
      "gate-twice-call",
    );
    expect(verdict.blocked).toBe("");
    expect(verdict.programs).toEqual([program]);
    expect(asked).toEqual([`Run ${program}??`]);
    expect(takeGuardRelease("gate-twice-call", program)).toBe(true);
    expect(takeGuardRelease("gate-twice-call", program)).toBe(true);
    expect(takeGuardRelease("gate-twice-call", program)).toBe(false);
  } finally {
    clearInterval(pump);
    release();
    clearGateEntry(program, "", path);
  }
});
