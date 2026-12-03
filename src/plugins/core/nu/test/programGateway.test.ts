import { beforeEach, expect, test } from "bun:test";

import { noteGuardRelease, takeGuardRelease } from "../lib/guardRelease";
import type { ProgramAnswer, ProgramStarter } from "../lib/program";
import { programStarterFor } from "../tools/programGateway";

// The interpreter only starts a program the guard cleared for this call. These
// cases stand in a runner, so nothing reaches the machine.
const started: ProgramAnswer[] = [];

// Each case counts the programs *it* started, so the tally a runner keeps does
// not carry from one case into the next.
beforeEach(() => {
  started.length = 0;
});

const runner: ProgramStarter = async (asked) => {
  const answer: ProgramAnswer = {
    stdout: `${asked.command} answered`,
    stderr: "",
    code: 0,
  };
  started.push(answer);
  return answer;
};

const start = (toolCallId: string, command: string): Promise<ProgramAnswer> =>
  programStarterFor(toolCallId, runner)({ command, args: ["run", "x"] });

const refusalOf = async (run: Promise<unknown>): Promise<string> =>
  String(
    await run.then(
      () => "started",
      (cause: unknown) =>
        `${cause instanceof Error ? cause.message : String(cause)} ${
          (cause as { hint?: string })?.hint ?? ""
        }`,
    ),
  );

test("a program nobody cleared does not start", async () => {
  const refusal = await refusalOf(start("call-1", "bun"));
  expect(refusal).toContain("was not cleared for this call");
  expect(started.length).toBe(0);
});

test("a program the guard cleared starts, and its clearance is spent", async () => {
  noteGuardRelease("call-2", ["bun"]);
  expect(await start("call-2", "bun")).toEqual({
    stdout: "bun answered",
    stderr: "",
    code: 0,
  });
  expect(started.length).toBe(1);
  const again = await refusalOf(start("call-2", "bun"));
  expect(again).toContain("was not cleared");
  expect(started.length).toBe(1);
});

test("one clearance does not cover another program of the same call", async () => {
  noteGuardRelease("call-3", ["bun", "tsc"]);
  await start("call-3", "tsc");
  await start("call-3", "bun");
  expect(started.length).toBe(2);
  const third = await refusalOf(start("call-3", "rm"));
  expect(third).toContain("was not cleared");
  expect(started.length).toBe(2);
});

test("a clearance written for one call does not stand for another", async () => {
  noteGuardRelease("call-4", ["bun"]);
  const refusal = await refusalOf(start("call-5", "bun"));
  expect(refusal).toContain("was not cleared");
  expect(takeGuardRelease("call-4", "bun")).toBe(true);
});
