import { describe, expect, test } from "bun:test";
import {
  type PromptTemplate,
  type SourceInfo,
} from "@earendil-works/pi-coding-agent";

import { pillsFromTemplates } from "./pills";

const source = (
  scope: "user" | "project" | "temporary",
  name: string,
): SourceInfo => ({
  path: sourcePath(scope, name),
  source: scope === "temporary" ? "extension:mu" : "auto",
  scope,
  origin: "top-level",
});

const sourcePath = (scope: "user" | "project" | "temporary", name: string) =>
  scope === "project"
    ? `.pi/prompts/${name}.md`
    : scope === "temporary"
      ? `.mu/prompts/${name}.md`
      : `~/.pi/prompts/${name}.md`;

const template = (
  name: string,
  description: string,
  over: {
    hint?: string;
    scope?: "user" | "project" | "temporary";
  } = {},
): PromptTemplate => ({
  name,
  description,
  content: `${description}: $@`,
  sourceInfo: source(over.scope ?? "user", name),
  filePath: sourcePath(over.scope ?? "user", name),
  ...(over.hint === undefined ? {} : { argumentHint: over.hint }),
});

const HEADING = "# Update pkgs/ and overlays/ to Latest Versions";

const CUT = "Compare a photo's frame with the tile it lands in and rep…";

describe("a prompt template as the card offers it", () => {
  test("a template that only has a heading to describe itself prints prose", () => {
    const [pill] = pillsFromTemplates([template("update-pkgs", HEADING)]);

    expect(pill.description).toBe(
      "Update pkgs/ and overlays/ to Latest Versions",
    );
  });

  test("a pi's cut inside a word is taken back to the last whole word", () => {
    const [pill] = pillsFromTemplates([template("shots", CUT)]);
    expect(pill.description).toBe(
      "Compare a photo's frame with the tile it lands…",
    );

    expect(pill.description).not.toContain("...");
    expect(pill.description.endsWith("…")).toBe(true);
  });

  test("a cut that leaves a connective hanging drops that word too", () => {
    const [pill] = pillsFromTemplates([
      template(
        "capture",
        "Render one story, read the shot and compare it with th…",
      ),
    ]);
    expect(pill.description).toBe(
      "Render one story, read the shot and compare it…",
    );
  });

  test("a description written in frontmatter is kept whole", () => {
    const [pill] = pillsFromTemplates([
      template(
        "review",
        "Review the working copy diff and **name** the risk in each file",
      ),
    ]);

    expect(pill.description).toBe(
      "Review the working copy diff and name the risk in each file",
    );
  });

  test("the body travels with the name, and no argument slot with it", () => {
    const [pill] = pillsFromTemplates([
      template("capture", "Render one story and read the shot", {
        hint: "<Title/story>",
      }),
    ]);
    expect(pill.body).toBe("Render one story and read the shot: $@");

    expect("hint" in pill).toBe(false);
    expect("invocation" in pill).toBe(false);
  });

  test("the project's own templates stand before the config's", () => {
    const pills = pillsFromTemplates([
      template("audit", "Audit the flake inputs"),
      template("update-pkgs", HEADING, { scope: "project" }),
      template("gate", "Typecheck, then render the stories that changed"),
    ]);

    expect(pills.map((pill) => pill.name)).toEqual([
      "update-pkgs",
      "audit",
      "gate",
    ]);
  });

  test("mu's own folder stands with the config's, not with the project's", () => {
    const pills = pillsFromTemplates([
      template("shots", "Compare a photo's frame with the tile it lands in", {
        scope: "temporary",
      }),
      template("gate", "Typecheck, then render the stories that changed", {
        scope: "project",
      }),
    ]);

    expect(pills.map((pill) => pill.name)).toEqual(["gate", "shots"]);
  });

  test("one name is offered once", () => {
    const pills = pillsFromTemplates([
      template("gate", "Typecheck, then render the stories that changed", {
        scope: "project",
      }),
      template("gate", "Typecheck", { scope: "user" }),
    ]);
    expect(pills).toHaveLength(1);

    expect(pills[0].description).toBe(
      "Typecheck, then render the stories that changed",
    );
  });

  test("a template that says nothing about itself is still offered by name", () => {
    const [pill] = pillsFromTemplates([template("wip", "")]);
    expect(pill.name).toBe("wip");
    expect(pill.description).toBe("");
  });
});
