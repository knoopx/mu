// SCRATCH PROBE — not a keeper. Stages the chat window over a long log and
// watches whether the log's end state flickers from frame to frame.
import { afterEach, describe, expect, test } from "vitest";
import { releaseAll } from "../../../../test/harness";
import { chatWindow } from "../../../../test/stage/window";
import { JUMP_TO_LATEST } from "../components/JumpToLatest";
import { patchRows } from "../../../../test/fixtures/patch";
import { ran, userTurn, answer } from "../../../../test/fixtures/turn";
import { MAX_PATCH_ROWS } from "../lib/agent/patchView";
import type { TranscriptItem } from "../lib/agent/transcriptState";

afterEach(releaseAll);

const errors: string[] = [];
const realError = console.error;
console.error = (...args: unknown[]): void => {
  const line = args.map((arg) => String(arg)).join(" ");
  errors.push(line);
  if (line.includes("Maximum update depth")) realError(line.slice(0, 200));
};

const LISTING = [
  "total 4",
  "drwxr-xr-x 1 dana users  26 sep 13 03:54 .",
  "-rw-r--r-- 1 dana users 122 sep 13 03:54 subtasks.json",
  "-rw-r--r-- 1 dana users 512 sep 13 03:54 plan.json",
].join("\n");

function lensLog(count: number): TranscriptItem[] {
  const items: TranscriptItem[] = [];
  for (let i = 0; i < count; i += 1) {
    items.push(userTurn(`u-${String(i)}`, `turn ${String(i)} — a long line of prose that fills the row out to its edge so the log runs long`, i));
    items.push(
      ran(
        `c-edit-${String(i)}`,
        "edit",
        {
          path: "src/plugins/core/lib/composer/panelHeight.ts",
          edits: [{ oldText: "row 1", newText: "row 1 fixed" }],
        },
        "Successfully replaced 1 block.",
        i * 100,
        { details: { patch: patchRows(MAX_PATCH_ROWS - 4).join("\n") } },
      ),
    );
    items.push(
      ran(`c-ls-${String(i)}`, "bash", { command: "ls -la" }, LISTING, i * 100 + 20),
    );
    items.push(answer(`a-${String(i)}`, `answer ${String(i)}`));
  }
  return items;
}

describe("long log frames", () => {
  test("the end chip holds its place across frames", async () => {
    const screen = await chatWindow({ items: lensLog(24) });

    const seen: number[] = [];
    for (let frame = 0; frame < 10; frame += 1) {
      await screen.frame();
      seen.push(screen.mentions(JUMP_TO_LATEST));
    }
    realError(`chip per frame: ${seen.join(",")}`);

    const loops = errors.filter((line) =>
      line.includes("Maximum update depth"),
    );
    realError(`LOOPS: ${String(loops.length)} of ${String(errors.length)} errors`);
    expect(loops.length).toBe(0);
  });
});
