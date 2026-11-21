import { fakeDisk } from "../../../../test/disk";
import { mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { describe, expect, test } from "vitest";

import { PROMPT_ICON } from "../constants";
import { templateCommandsOf } from "./command";

const folder = (files: Record<string, string>): string => {
  const root = fakeDisk.folder("mu-prompt-commands");
  for (const [name, text] of Object.entries(files)) {
    const path = join(root, name);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, text, "utf8");
  }
  return root;
};

const ROOT = folder({
  ".pi/prompts/review.md":
    "---\ndescription: Review the working copy diff\n---\nReview it.",
  ".mu/prompts/capture.md":
    "---\ndescription: Render one story and read the shot\nargument-hint: <Title/story>\n---\nRender it.",
});

describe("a prompt file as a palette command", () => {
  test("one command per file, named by the file under `prompt:`", () => {
    expect(templateCommandsOf(ROOT).map((command) => command.name)).toEqual([
      "prompt:review",
      "prompt:capture",
    ]);
  });

  test("the row says what the template does", () => {
    const [review] = templateCommandsOf(ROOT);
    expect(review?.description).toBe("Review the working copy diff");
  });

  test("the command carries the file's words, and opens or runs nothing", () => {
    const commands = templateCommandsOf(ROOT);

    expect(commands.map((command) => command.instruction)).toEqual([
      "Review it.",
      "Render it.",
    ]);

    for (const command of commands) {
      expect(command.run).toBeUndefined();
      expect(command.target).toBeUndefined();
      expect(command.act).toBeUndefined();
      expect(command.icon).toBe(PROMPT_ICON);
    }
  });

  test("a name the app already calls its own yields the palette to it", () => {
    const names = templateCommandsOf(ROOT, ["model", "Review", ""]).map(
      (command) => command.name,
    );

    expect(names).toEqual(["prompt:capture"]);
  });

  test("a folder with no prompt files earns no command", () => {
    expect(templateCommandsOf(fakeDisk.folder("mu-bare"))).toEqual(
      [],
    );
  });

  test("a file with no words under its front matter earns no command", () => {
    const root = folder({
      ".pi/prompts/stub.md": "---\ndescription: Says what it would do\n---\n\n",
    });

    expect(templateCommandsOf(root)).toEqual([]);
  });
});
