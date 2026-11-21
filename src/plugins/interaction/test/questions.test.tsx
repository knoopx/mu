import { afterEach, describe, expect, test } from "bun:test";
import { releaseAll, stage } from "../../../../test/harness";
import { logScene } from "../../../../test/stage/log";
import { AskComposer } from "../components/AskComposer";
import type { AskResponse } from "../types";
import {
  ASK_FORK_ITEMS,
  ASK_FORK_REQUESTS,
  ASK_MULTI_REQUEST,
} from "./fixtures/ask-fork";

afterEach(releaseAll);

const askStage = async (
  index: number,
  answers: AskResponse[],
  cancelled: number[],
) =>
  stage(
    <AskComposer
      request={ASK_FORK_REQUESTS[index]!}
      onAnswer={(response) => answers.push(response)}
      onCancel={() => cancelled.push(1)}
    />,
    { width: 1280, height: 800 },
  );

const multiStage = async (answers: AskResponse[], cancelled: number[]) =>
  stage(
    <AskComposer
      request={ASK_MULTI_REQUEST}
      onAnswer={(response) => answers.push(response)}
      onCancel={() => cancelled.push(1)}
    />,
    { width: 1280, height: 800 },
  );

describe("the question in the log", () => {
  test("a running ask row counts its questions and says where they are answered", async () => {
    const screen = await logScene({ items: ASK_FORK_ITEMS });
    expect(screen.says("ask-user")).toBe(true);
    expect(screen.says("2 questions")).toBe(true);
    expect(screen.says("Waiting for the answer in the composer")).toBe(true);

    const cells = new Set(
      (screen.joined().match(/[\u2800-\u28FF]/g) ?? []).map(String),
    );
    expect(cells.size).toBe(1);
  });

  test("the log does not hold the choice itself", async () => {
    const screen = await logScene({ items: ASK_FORK_ITEMS });

    expect(screen.says("Delete the file (Recommended)")).toBe(false);
    expect(screen.says("Rewrite the two rules to read file sources")).toBe(
      false,
    );
  });
});

describe("the question in the composer", () => {
  test("it states the question, and the reason for asking it", async () => {
    const screen = await askStage(0, [], []);
    expect(
      screen.says(
        "`legacy-python.json` has not blocked anything in nine weeks. Retire it, or keep it?",
      ),
    ).toBe(true);

    expect(screen.says("Coverage says:")).toBe(true);
    expect(screen.says("legacy-python 0")).toBe(true);
  });

  test("every option is one row, and the row under the cursor says what it would do", async () => {
    const screen = await askStage(0, [], []);
    expect(screen.says("Delete the file (Recommended)")).toBe(true);
    expect(screen.says("Rewrite the two rules to read file sources")).toBe(
      true,
    );
    expect(screen.says("Leave it armed")).toBe(true);
    expect(
      screen.says("its two cases are already covered by the file-domain rules"),
    ).toBe(true);

    const recommended = screen.inkOf("(Recommended)")[0]!;
    const rewrite = screen.inkOf(
      "Rewrite the two rules to read file sources",
    )[0]!;
    expect(recommended.y).toBeLessThan(rewrite.y);
  });

  test("the panel prints the keys it takes", async () => {
    const screen = await askStage(0, [], []);
    const ink = screen.inkOf("").map((entry) => entry.text);
    expect(ink).toContain("Select");
    expect(ink).toContain("Answer");
    expect(ink).toContain("Cancel");
  });

  test("Enter answers with the option under the cursor", async () => {
    const answers: AskResponse[] = [];
    const screen = await askStage(0, answers, []);
    await screen.press("enter");
    expect(answers.length).toBe(1);
    expect(answers[0]!.kind).toBe("selection");
    expect(
      answers[0]!.kind === "selection" && answers[0]!.selections,
    ).toContain("Delete the file (Recommended)");
  });

  test("the arrows move the choice, and the answer moves with it", async () => {
    const answers: AskResponse[] = [];
    const screen = await askStage(0, answers, []);
    await screen.press("down");
    await screen.press("enter");
    expect(
      answers[0]!.kind === "selection" && answers[0]!.selections.join(" "),
    ).toContain("Rewrite the two rules to read file sources");
  });

  test("Cancel is its own answer, and it is the key the panel prints", async () => {
    const answers: AskResponse[] = [];
    const cancelled: number[] = [];
    const screen = await askStage(0, answers, cancelled);

    expect(screen.inkOf("").map((entry) => entry.text)).toContain("Cancel");
    await screen.press("escape");
    expect(answers.length).toBe(0);
    expect(cancelled.length).toBe(1);
  });

  test("Space answers nothing on a single-choice question", async () => {
    const answers: AskResponse[] = [];
    const screen = await askStage(0, answers, []);
    await screen.press("space");
    expect(answers.length).toBe(0);
    expect(screen.says("Selected")).toBe(false);
  });
});

describe("a multi-choice question in the composer", () => {
  test("Space checks the option under the cursor, and answers nothing yet", async () => {
    const answers: AskResponse[] = [];
    const screen = await multiStage(answers, []);

    expect(screen.inkOf("").map((entry) => entry.text)).toContain("Check");
    expect(screen.inkOf("").map((entry) => entry.text)).toContain("Next");

    await screen.press("space");
    expect(answers.length).toBe(0);
    expect(screen.says("Selected")).toBe(true);
  });

  test("Space again takes the check off", async () => {
    const answers: AskResponse[] = [];
    const screen = await multiStage(answers, []);
    await screen.press("space");
    await screen.press("space");
    expect(answers.length).toBe(0);
    expect(screen.says("Selected")).toBe(false);
  });

  test("Enter moves on with the checks it carries", async () => {
    const answers: AskResponse[] = [];
    const screen = await multiStage(answers, []);
    await screen.press("space");
    await screen.press("down");
    await screen.press("space");
    await screen.press("enter");

    expect(answers.length).toBe(1);
    const answer = answers[0]!;
    expect(
      answer.kind === "selection" && answer.selections.sort().join(" | "),
    ).toBe("Publish the notes | Sign the archive (Recommended)");
  });

  test("Enter with nothing checked moves on and selects nothing", async () => {
    const answers: AskResponse[] = [];
    const screen = await multiStage(answers, []);
    await screen.press("enter");

    expect(answers.length).toBe(1);
    const answer = answers[0]!;
    expect(answer.kind === "selection" && answer.selections.length).toBe(0);
  });

  test("the cursor is where Space checks", async () => {
    const answers: AskResponse[] = [];
    const screen = await multiStage(answers, []);
    await screen.press("down");
    await screen.press("down");
    await screen.press("space");
    await screen.press("enter");

    const answer = answers[0]!;
    expect(answer.kind === "selection" && answer.selections.join("")).toBe(
      "Warm the download cache",
    );
  });
});
