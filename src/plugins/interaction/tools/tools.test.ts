// ask-user waits at the window for the person. The window is the seam: the store it
// asks is the app's own, mounted or not, so these tests mount it, answer it, and let
// the normalising and the refusals above run for real.
import { describe, expect, test } from "vitest";
import { createAdvanceResponse, createFreeformResponse } from "../lib/normalize";
import { askStore } from "../lib/store";
import { askUserCommand } from "./askUser";
import type { AskUserParams } from "../types";

interface Answered {
  text: string;
  details: { answers: { id: string; selected: string[]; custom?: string }[]; cancelled: boolean };
}

const option = (label: string, description: string) => ({ label, description });

const question = (over: Record<string, unknown> = {}) => ({
  id: "which",
  question: "Which way should this go?",
  context: "Two changes are possible.",
  options: [option("Do it now", "Writes the change."), option("Leave it", "Writes nothing.")],
  allowMultiple: false,
  ...over,
});

async function call(params: AskUserParams): Promise<Answered> {
  const result = (await askUserCommand.execute(
    "call",
    params,
    undefined,
    undefined,
    {} as never,
  )) as {
    content: { type: string; text?: string }[];
    details: Answered["details"];
  };
  return {
    text: result.content
      .map((part) => (part.type === "text" ? (part.text ?? "") : ""))
      .join("\n"),
    details: result.details,
  };
}

/** Starts a call and answers the window once it is asking. */
async function answeredBy(
  params: AskUserParams,
  answer: () => void,
): Promise<Answered> {
  const release = askStore.mountUi();
  try {
    const pending = call(params);
    answer();
    return await pending;
  } finally {
    release();
  }
}

describe("ask-user", () => {
  test("with no window to ask in, it answers with the questions in plain text", async () => {
    const failure = await call({ questions: [question()] }).then(
      () => "",
      (error: Error) => error.message,
    );
    expect(failure).toContain("Which way should this go?");
    expect(failure).toContain("1. Do it now — Writes the change.");
    expect(failure).toContain("2. Leave it — Writes nothing.");
  });

  test("it refuses two questions carrying the same words", async () => {
    await expect(
      call({ questions: [question(), question({ id: "other" })] }),
    ).rejects.toThrow("Duplicate question text");
  });

  test("it refuses two options in one question carrying the same label", async () => {
    await expect(
      call({
        questions: [
          question({
            options: [option("Same", "One."), option("Same", "Two.")],
          }),
        ],
      }),
    ).rejects.toThrow("Duplicate option label");
  });

  test("it waits at the window and answers with the label chosen", async () => {
    const answer = await answeredBy({ questions: [question()] }, () =>
      askStore.answer(createAdvanceResponse(["Leave it"])),
    );
    expect(answer.details.cancelled).toBe(false);
    expect(answer.details.answers).toEqual([{ id: "which", selected: ["Leave it"] }]);
    expect(answer.text).toContain("Leave it");
  });

  test("it asks the questions in order, and each answer names its own id", async () => {
    const answer = await answeredBy(
      {
        questions: [
          question({ id: "first" }),
          question({ id: "second", question: "And then?" }),
        ],
      },
      () => {
        askStore.answer(createAdvanceResponse(["Do it now"]));
        askStore.answer(createAdvanceResponse(["Leave it"]));
      },
    );
    expect(answer.details.answers).toEqual([
      { id: "first", selected: ["Do it now"] },
      { id: "second", selected: ["Leave it"] },
    ]);
  });

  test("it keeps the words the person typed beside the choice", async () => {
    const answer = await answeredBy({ questions: [question()] }, () =>
      askStore.answer(createAdvanceResponse(["Leave it"], "  but not yet  ")),
    );
    expect(answer.details.answers).toEqual([
      { id: "which", selected: ["Leave it"], custom: "but not yet" },
    ]);
  });

  test("it takes a freeform answer as the whole answer", async () => {
    const freeform = createFreeformResponse("  something else  ");
    if (freeform === null) throw new Error("the freeform answer was empty");
    const answer = await answeredBy({ questions: [question()] }, () =>
      askStore.answer(freeform),
    );
    expect(answer.details.answers).toEqual([
      { id: "which", selected: [], custom: "something else" },
    ]);
  });

  test("a cancelled call says so and holds no selection", async () => {
    const answer = await answeredBy({ questions: [question()] }, () =>
      askStore.cancel(),
    );
    expect(answer.details.cancelled).toBe(true);
    expect(answer.details.answers).toEqual([]);
    expect(answer.text).toContain('"cancelled":true');
  });

  test("it trims the words it was given before asking", async () => {
    const answer = await answeredBy(
      { questions: [question({ id: "  padded  " })] },
      () => askStore.answer(createAdvanceResponse(["  Leave it  "])),
    );
    expect(answer.details.answers).toEqual([{ id: "padded", selected: ["Leave it"] }]);
  });
});