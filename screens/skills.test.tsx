import { expect } from "bun:test";
import { WINDOW, frame, screenTest, window } from "./rig";
import { join } from "node:path";
import { pickMode } from "../src/plugins/core/lib/composer/mode";
import { skillBandRows } from "../src/plugins/skills/test/skills";
import { answer, usage, userTurn } from "../test/fixtures/turn";

screenTest(
  "the skills this build carries: the shipped pages and the ones a session kept",
  async () => {
    const rows = skillBandRows();
    const screen = await window({
      items: [
        userTurn(
          "u-shelf-stale",
          "what skills does this build carry, and which of them have gone stale?",
          0,
        ),
        {
          ...answer(
            "a-shelf-stale",
            "Seven pages were kept here by sessions, and the ties say which is read with which. A page that points at a name nobody holds is said, not hidden, and the read count and the age ride the row so a stale page is visible without opening it.",
          ),
          usage: usage(5_910, 280, 0, 1, 2),
        },
      ],
      mode: pickMode("skills", ""),
    });
    const band = screen.words().join(" ");

    expect(rows.length).toBeGreaterThan(0);
    expect(band).toContain("kept by sessions");
    expect(band).toContain("release-day");
    expect(band).toContain("nightly-cleanup");
    await frame("skills", screen, WINDOW);
  },
);
