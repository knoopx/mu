import { expect } from "bun:test";
import { TALL, frame, screenTest, window } from "./rig";
import {
  QUALITY_COMPLEXITY_ITEM,
  QUALITY_DUPES_ITEM,
} from "../test/fixtures/quality";
import { userTurn } from "../test/fixtures/turn";

screenTest(
  "what the code says about itself: hotspots and duplicated blocks",
  async () => {
    const screen = await window(
      {
        items: [
          userTurn("u-quality", "what is rotten in here, and what is dead", 0),
          QUALITY_COMPLEXITY_ITEM,
          QUALITY_DUPES_ITEM,
        ],
      },
      TALL,
    );
    expect(screen.words().length).toBeGreaterThan(40);
    await frame("code-quality", screen, TALL);
  },
);
