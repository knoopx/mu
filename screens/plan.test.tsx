import { expect } from "bun:test";
import { WINDOW, frame, screenTest, window } from "./rig";
import {
  PLAN_LATER_ITEM,
  PLAN_LATER_PARAMS,
  PLAN_OPEN_ITEM,
  PLAN_OPEN_PARAMS,
} from "../test/fixtures/plan";
import { ran, userTurn } from "../test/fixtures/turn";

screenTest(
  "the plan, with timings: the steps the session wrote down and how long each ran",
  async () => {
    // The pane folds the plan off the two `plan` calls the log holds.
    const screen = await window({
      items: [
        userTurn(
          "u-plan-worked",
          "work the plan you wrote down, and tell me where you got to",
          0,
        ),
        PLAN_OPEN_ITEM,
        PLAN_LATER_ITEM,
      ],
    });

    expect(screen.countOf("Plan")).toBe(1);
    expect(screen.says("draw the plan rows in the log")).toBe(true);
    await frame("plan", screen, WINDOW);
  },
);
