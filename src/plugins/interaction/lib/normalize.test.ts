import { describe, expect, test } from "bun:test";

import { buildPlainTextPrompt, normalizeQuestions } from "./normalize";
import type { AskUserParams } from "../types";

function params(questions: AskUserParams["questions"]): AskUserParams {
  return { questions };
}

describe("buildPlainTextPrompt", () => {
  test("numbers every question and every option, label and description both", () => {
    const prompt = buildPlainTextPrompt(
      normalizeQuestions(
        params([
          {
            id: "board",
            question: "Which board do I build?",
            context: "mu registers four views today.",
            allowMultiple: true,
            options: [
              {
                label: "Map",
                description: "figures: an offline basemap and a pane.",
              },
              { label: "Keys", description: "core: a searchable keymap." },
            ],
          },
        ]),
      ),
    );

    const lines = prompt.split("\n");
    expect(lines).toContain("1. [board] Which board do I build?");
    expect(lines).toContain("Options:");
    expect(lines).toContain("1. Map — figures: an offline basemap and a pane.");
    expect(lines).toContain("2. Keys — core: a searchable keymap.");
  });

  test("numbers each question in its own run, so an answer can name one by number", () => {
    const prompt = buildPlainTextPrompt(
      normalizeQuestions(
        params([
          {
            id: "first",
            question: "First?",
            context: "one",
            allowMultiple: false,
            options: [{ label: "A", description: "the A move" }],
          },
          {
            id: "second",
            question: "Second?",
            context: "two",
            allowMultiple: false,
            options: [{ label: "B", description: "the B move" }],
          },
        ]),
      ),
    );

    expect(prompt).toContain("1. [first] First?");
    expect(prompt).toContain("2. [second] Second?");
  });

  test("says so when a question has nothing to choose between", () => {
    const prompt = buildPlainTextPrompt(
      normalizeQuestions(
        params([
          {
            id: "path",
            question: "Which path?",
            context: "no options fit",
            allowMultiple: false,
            options: [],
          },
        ]),
      ),
    );

    expect(prompt).toContain("(freeform answer)");
    expect(prompt).not.toContain("Options:");
  });
});
