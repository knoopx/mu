// Escape is the window's stop press, and a caret call runs a program under it.
// The tool is handed the turn's signal, and the interpreter has to carry it to
// the program it starts: without it the press stops the snippet and leaves the
// program running until its timeout comes.
//
// Both cases name a program the machine does not hold, so neither starts
// anything. A stopped turn refuses before the spawn; a turn still running gets
// as far as the spawn and is refused there. The difference between the two
// refusals is the signal, and nothing else.
import { expect, test } from "bun:test";
import { noteGuardRelease } from "../lib/guardRelease";
import { nuTool } from "../tools/nu";

const PROGRAM = "mu-no-such-program";

const context = {
  tools: [],
  executeTool: async (): Promise<undefined> => undefined,
};

const call = nuTool.execute as unknown as (
  toolCallId: string,
  params: { snippet: string },
  signal: AbortSignal | undefined,
  onUpdate: undefined,
  ctx: unknown,
) => Promise<{ content: { type: string; text: string }[] }>;

const answerOf = async (
  toolCallId: string,
  signal: AbortSignal | undefined,
): Promise<string> => {
  const answer = await call(
    toolCallId,
    { snippet: `^${PROGRAM}` },
    signal,
    undefined,
    context,
  );
  return answer.content.map((part) => part.text).join("\n");
};

test("a stopped turn stops the program the snippet started", async () => {
  noteGuardRelease("caret-stopped", [PROGRAM]);
  const stopped = new AbortController();
  stopped.abort();
  const answer = await answerOf("caret-stopped", stopped.signal);
  expect(answer).toContain("was stopped before it answered");
});

test("a turn still running reaches the program", async () => {
  noteGuardRelease("caret-running", [PROGRAM]);
  const answer = await answerOf("caret-running", new AbortController().signal);
  expect(answer).toContain("is not on PATH");
});