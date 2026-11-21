import { expect } from "bun:test";
import { WINDOW, frame, screenTest, window } from "./rig";
import {
  guardrailsScene,
  PANEL_RULES,
  stubGuardrails,
} from "../test/fixtures/guardrails";

screenTest(
  "guardrails stop dangerous commands: the row names the rule",
  async () => {
    stubGuardrails(PANEL_RULES);
    const screen = await window({ items: guardrailsScene() });
    expect(screen.words().length).toBeGreaterThan(15);
    await frame("guardrails", screen, WINDOW);
  },
);
