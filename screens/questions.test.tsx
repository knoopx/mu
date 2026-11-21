import { expect } from "bun:test";
import { WINDOW, frame, screenTest, window } from "./rig";
import { askStore } from "../src/plugins/interaction/lib/store";
import { HISTORY_ITEMS } from "../src/plugins/core/test/fixtures/history-tree";
import { ASK_FORK_QUESTIONS } from "../src/plugins/interaction/test/fixtures/ask-fork";

screenTest(
  "when the agent needs a decision from you: the question and its options",
  async () => {
    askStore.run(ASK_FORK_QUESTIONS, undefined);
    const screen = await window({ items: HISTORY_ITEMS });
    expect(
      screen.says(
        "`legacy-python.json` has not blocked anything in nine weeks. Retire it, or keep it?",
      ),
    ).toBe(true);
    await frame("questions", screen, WINDOW);
    askStore.cancel();
  },
);
