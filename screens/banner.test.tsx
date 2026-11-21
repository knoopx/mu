import { expect } from "bun:test";
import { PAGE, frame, screenTest, window } from "./rig";
import { join } from "node:path";
import { PROMPT_TEMPLATES } from "../test/fixtures/project";
import { BANNER_REPO } from "../test/fixtures/bannerRepo";

screenTest(
  "the screen before you type: the folder, its activity, its changes, its commands",
  async () => {
    const screen = await window(
      {
        items: [],
        banners: ["header", "prompts", "activity", "changes"],
        promptTemplates: PROMPT_TEMPLATES,
        repo: BANNER_REPO,
      },
      PAGE,
    );
    const page = screen.words().join(" ");

    expect(page).toContain("Activity");
    expect(page).toContain("changes in");
    expect(page).toContain("Changes");
    expect(page).toContain("TypeScript");

    expect(page).toContain("capture");
    expect(screen.mentions("/capture")).toBe(0);
    await frame("banner", screen, PAGE);
  },
);
