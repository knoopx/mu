import { expect } from "bun:test";
import { TALL, frame, screenTest, window } from "./rig";
import {
  GITHUB_REPO_ITEM,
  GITHUB_PR_ITEM,
  GITHUB_FILE_ITEM,
} from "../test/fixtures/github";

screenTest(
  "GitHub without leaving the window: repo, pull request, file",
  async () => {
    const screen = await window(
      { items: [GITHUB_REPO_ITEM, GITHUB_PR_ITEM, GITHUB_FILE_ITEM] },
      TALL,
    );
    expect(screen.words().length).toBeGreaterThan(20);
    await frame("github", screen, TALL);
  },
);
