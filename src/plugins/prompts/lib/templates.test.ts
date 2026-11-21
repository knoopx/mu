import { fakeDisk } from "../../../../test/disk";
import { mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { describe, expect, test } from "vitest";

import { MAX_DESCRIPTION_CHARS, MAX_PROMPT_COMMANDS } from "../constants";
import { readTemplates } from "./templates";

const folder = (files: Record<string, string>): string => {
  const root = fakeDisk.folder("mu-prompts");
  for (const [name, text] of Object.entries(files)) {
    const path = join(root, name);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, text, "utf8");
  }
  return root;
};

const piOf = (name: string, text: string): Record<string, string> => ({
  [`.pi/prompts/${name}.md`]: text,
});

const namesOf = (root: string): string[] =>
  readTemplates(root).map((template) => template.name);

describe("readTemplates", () => {
  test("both folders are read, pi's first and mu's after it", () => {
    const root = folder({
      ".mu/prompts/shots.md":
        "Compare a photo's frame with the tile it lands in",
      ".pi/prompts/review.md": "Review the working copy diff",
      ".pi/prompts/gate.md": "Typecheck, then render the stories",
    });

    expect(namesOf(root)).toEqual(["gate", "review", "shots"]);
    expect(readTemplates(root)[2]?.dir).toBe(".mu/prompts");
    expect(readTemplates(root)[0]?.dir).toBe(".pi/prompts");
  });

  test("the file's name is the command, and the path is the file", () => {
    const root = folder(piOf("describe", "Write the change description"));

    const [template] = readTemplates(root);
    expect(template?.name).toBe("describe");
    expect(template?.filePath).toBe(join(root, ".pi/prompts/describe.md"));
  });

  test("front matter says what it does, and the body carries the words", () => {
    const root = folder(
      piOf(
        "capture",
        "---\ndescription: Render one story and read the shot\nargument-hint: <Title/story>\n---\nRender one story.",
      ),
    );

    const [template] = readTemplates(root);
    expect(template?.description).toBe("Render one story and read the shot");
    expect(template?.body).toBe("Render one story.");
  });

  test("front matter in quotes is kept without its quotes", () => {
    const root = folder(
      piOf(
        "shots",
        '---\ndescription: "Compare a frame with its tile"\n---\nBody',
      ),
    );

    expect(readTemplates(root)[0]?.description).toBe(
      "Compare a frame with its tile",
    );
    expect(readTemplates(root)[0]?.body).toBe("Body");
  });

  test("no front matter: the first line of the body says what it does", () => {
    const root = folder(
      piOf(
        "gate",
        "\n\n# Typecheck, then render the stories that changed\n\nbun test",
      ),
    );

    expect(readTemplates(root)[0]?.description).toBe(
      "# Typecheck, then render the stories that changed",
    );
    // The whole body travels, so the run reads the words after its title too.
    expect(readTemplates(root)[0]?.body).toBe(
      "# Typecheck, then render the stories that changed\n\nbun test",
    );
  });

  test("a first line longer than a caption is cut where pi cuts it", () => {
    const line = "r".repeat(MAX_DESCRIPTION_CHARS + 20);
    const root = folder(piOf("long", line));

    const [template] = readTemplates(root);
    expect(template?.description).toBe(`${"r".repeat(MAX_DESCRIPTION_CHARS)}…`);
  });

  test("a file that says nothing has no description and no words", () => {
    const root = folder(piOf("wip", "---\n---\n\n"));

    const [template] = readTemplates(root);
    expect(template?.description).toBe("");
    expect(template?.body).toBe("");
  });

  test("a folder that is not there, and a project with neither, add nothing", () => {
    expect(namesOf(fakeDisk.folder("mu-empty"))).toEqual([]);
    expect(
      namesOf(folder({ ".pi/prompts/keep.md": "Only mu's folder is missing" })),
    ).toEqual(["keep"]);
  });

  test("only the folder's own markdown files are read", () => {
    const root = folder({
      ".pi/prompts/keep.md": "Kept",
      ".pi/prompts/nested/deeper.md":
        "A package narrows discovery, mu does not",
      ".pi/prompts/README.md.bak": "Not markdown",
      ".pi/prompts/notes.txt": "Not markdown",
      ".mu/prompts": "A folder named like a file",
    });

    expect(namesOf(root)).toEqual(["keep"]);
  });

  test("a name both folders write is answered by the folder read first", () => {
    const root = folder({
      ".pi/prompts/review.md": "pi's own review",
      ".mu/prompts/review.md": "mu's own review",
    });

    const templates = readTemplates(root);
    expect(templates).toHaveLength(1);
    expect(templates[0]?.dir).toBe(".pi/prompts");
  });

  test("a name the palette cannot type earns no command", () => {
    const root = folder({
      ".pi/prompts/keep.md": "Kept",
      ".pi/prompts/.hidden.md": "Hidden",
      ".pi/prompts/two words.md": "Typed as two commands",
    });

    expect(namesOf(root)).toEqual(["keep"]);
  });

  test("the list stops at the cap, so a huge folder stays a palette", () => {
    const files: Record<string, string> = {};
    for (let i = 0; i < MAX_PROMPT_COMMANDS + 8; i += 1)
      files[`.pi/prompts/pad-${String(i).padStart(2, "0")}.md`] =
        `Pad ${String(i)}`;

    expect(readTemplates(folder(files))).toHaveLength(MAX_PROMPT_COMMANDS);
  });
});
