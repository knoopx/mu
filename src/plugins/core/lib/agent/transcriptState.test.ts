import { describe, expect, test } from "bun:test";

import {
  transcriptItemsFromMessages,
  transcriptReducer,
  type BashTranscriptItem,
  type TranscriptItem,
  type TranscriptState,
} from "./transcriptState";

const idle: TranscriptState = {
  items: [],
  isStreaming: false,
  queue: { steering: [], followUp: [] },
};

const runOf = (item: TranscriptItem): BashTranscriptItem => {
  if (item.kind !== "bash")
    throw new Error(`row is a ${item.kind}, not a command`);
  return item;
};

const START = {
  type: "bash_start",
  id: "bash-1",
  command: "bun run typecheck",
  ts: 1_700_000_000_000,
} as const;

describe("a command the window ran", () => {
  test("the row opens the moment the line starts, with no answer yet", () => {
    const next = transcriptReducer(idle, START);

    expect(next.items).toHaveLength(1);
    const run = runOf(next.items[0]!);
    expect(run.command).toBe("bun run typecheck");
    expect(run.status).toBe("running");
    expect(run.output).toBe("");
    expect(run.ts).toBe(1_700_000_000_000);
  });

  test("the output the command writes arrives in pieces", () => {
    const one = transcriptReducer(transcriptReducer(idle, START), {
      type: "bash_delta",
      id: "bash-1",
      delta: "12 pass",
    });
    const next = transcriptReducer(one, {
      type: "bash_delta",
      id: "bash-1",
      delta: ", 0 fail",
    });

    const run = runOf(next.items[0]!);
    expect(run.output).toBe("12 pass, 0 fail");
    expect(run.status).toBe("running");
  });

  test("the answer the command gave stands, and carries its code", () => {
    const ran = transcriptReducer(transcriptReducer(idle, START), {
      type: "bash_delta",
      id: "bash-1",
      delta: "src/a.ts:4:7 — error",
    });
    const next = transcriptReducer(ran, {
      type: "bash_end",
      id: "bash-1",
      command: "bun run typecheck",
      output: "src/a.ts:4:7 — error\nsrc/b.ts:1:1 — error",
      exitCode: 2,
      ts: 1_700_000_060_000,
    });

    const run = runOf(next.items[0]!);
    expect(run.status).toBe("error");
    expect(run.output).toBe("src/a.ts:4:7 — error\nsrc/b.ts:1:1 — error");
    expect(run.exitCode).toBe(2);
    expect(run.ts).toBe(1_700_000_060_000);
  });

  test("a line that answered cleanly stands answered", () => {
    const next = transcriptReducer(idle, {
      type: "bash_end",
      id: "bash-9",
      command: "bun test",
      output: "4 pass",
      exitCode: 0,
    });

    expect(runOf(next.items[0]!).status).toBe("ok");
  });

  test("a line stopped while it ran claims no exit code", () => {
    const ran = transcriptReducer(transcriptReducer(idle, START), {
      type: "bash_delta",
      id: "bash-1",
      delta: "watching for changes",
    });
    const next = transcriptReducer(ran, {
      type: "bash_end",
      id: "bash-1",
      command: "bun run typecheck",
      output: "watching for changes",
      stopped: true,
    });

    const run = runOf(next.items[0]!);
    expect(run.status).toBe("stopped");
    expect("exitCode" in run).toBe(false);
    expect(run.output).toBe("watching for changes");
  });

  test("a process killed by a signal leaves no exit code, and the row claims none", () => {
    const next = transcriptReducer(idle, {
      type: "bash_end",
      id: "bash-8",
      command: "bun run dev",
      output: "ready in 120ms",
    });

    const run = runOf(next.items[0]!);
    expect(run.status).toBe("stopped");
    expect("exitCode" in run).toBe(false);
    expect("ts" in run).toBe(false);
  });

  test("a piece for a row that already answered, or that the log lost, is dropped", () => {
    const answered = transcriptReducer(idle, {
      type: "bash_end",
      id: "bash-7",
      command: "bun test",
      output: "4 pass",
      exitCode: 0,
    });

    expect(
      transcriptReducer(answered, {
        type: "bash_delta",
        id: "bash-7",
        delta: "4 pass",
      }).items,
    ).toEqual(answered.items);
    expect(
      transcriptReducer(idle, {
        type: "bash_delta",
        id: "bash-gone",
        delta: "late",
      }).items,
    ).toEqual([]);
  });

  test("a line whose row the log lost still lands its answer", () => {
    const next = transcriptReducer(idle, {
      type: "bash_end",
      id: "bash-cleared",
      command: "bun test",
      output: "4 pass",
      exitCode: 0,
    });

    expect(next.items).toHaveLength(1);
    expect(runOf(next.items[0]!).output).toBe("4 pass");
  });

  test("a settled run leaves the command row standing", () => {
    const after = transcriptReducer({ ...idle, isStreaming: true }, START);
    const settled = transcriptReducer(after, {
      type: "settled",
      aborted: true,
    });

    expect(settled.isStreaming).toBe(false);
    expect(settled.items).toEqual(after.items);
  });

  test("the row stands where the run stood, among the turns it answered", () => {
    const items = transcriptItemsFromMessages([
      {
        role: "user",
        content: [{ type: "text", text: "run the suite" }],
        timestamp: 1_700_000_000_000,
      },
      {
        role: "bashExecution",
        command: "bun test",
        output: "3 pass, 0 fail",
        exitCode: 0,
        cancelled: false,
        truncated: false,
        timestamp: 1_700_000_060_000,
      },
      {
        role: "assistant",
        content: [{ type: "text", text: "the suite passes" }],
        timestamp: 1_700_000_070_000,
      },
    ]);

    expect(items.map((item) => item.kind)).toEqual([
      "user",
      "bash",
      "assistant",
    ]);
    const run = runOf(items[1]!);
    expect(run.command).toBe("bun test");
    expect(run.output).toBe("3 pass, 0 fail");
    expect(run.status).toBe("ok");
    expect(run.exitCode).toBe(0);
    expect(run.ts).toBe(1_700_000_060_000);
  });

  test("a line stopped in an earlier session stands stopped", () => {
    const items = transcriptItemsFromMessages([
      {
        role: "bashExecution",
        command: "bun run dev",
        output: "ready in 120ms",
        exitCode: undefined,
        cancelled: true,
        truncated: false,
        timestamp: 1_700_000_060_000,
      },
    ]);

    const run = runOf(items[0]!);
    expect(run.status).toBe("stopped");
    expect(run.output).toBe("ready in 120ms");
  });

  test("an entry with no command in it draws no row", () => {
    const items = transcriptItemsFromMessages([
      {
        role: "bashExecution",
        command: "",
        output: "nothing",
        exitCode: 0,
        timestamp: 1_700_000_000_000,
      },
    ]);

    expect(items).toEqual([]);
  });

  test("an output pi cut short still stands as the row's own text", () => {
    const run = runOf(
      transcriptItemsFromMessages([
        {
          role: "bashExecution",
          command: "bun run build",
          output: "… 900 earlier lines (940 total)\nbuilt",
          exitCode: 0,
          cancelled: false,
          truncated: true,
          fullOutputPath: "/tmp/mu-build.log",
          timestamp: 1_700_000_000_000,
        },
      ])[0]!,
    );

    expect(run.output).toBe("… 900 earlier lines (940 total)\nbuilt");
    expect(run.exitCode).toBe(0);
  });
});
