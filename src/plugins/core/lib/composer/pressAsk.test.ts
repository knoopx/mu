import { describe, expect, test } from "vitest";

import { pressAskOf } from "./pressAsk";

// One press weighs several branches, and each of them asks where the keyboard
// stands. The question is a round trip to the thread that draws, so a press asks
// it once and every branch is handed the same answer.
describe("one press asking where the keyboard stands", () => {
  test("the first ask of a press goes to the renderer", () => {
    let asked = 0;
    const focus = pressAskOf(() => {
      asked += 1;
      return 7;
    });

    expect(focus.ask()).toBe(7);
    expect(asked).toBe(1);
  });

  test("the branches of one press are handed the same answer, and ask once", () => {
    let asked = 0;
    const focus = pressAskOf(() => {
      asked += 1;
      return 7;
    });

    // The window chord, the panel's row, the draft field: three branches of one
    // keystroke, one question.
    expect(focus.ask()).toBe(7);
    expect(focus.ask()).toBe(7);
    expect(focus.ask()).toBe(7);
    expect(asked).toBe(1);
  });

  test("the next press asks again", () => {
    let asked = 0;
    const focus = pressAskOf(() => {
      asked += 1;
      return asked;
    });

    expect(focus.ask()).toBe(1);
    focus.begin();
    expect(focus.ask()).toBe(2);
    focus.begin();
    expect(focus.ask()).toBe(3);
    expect(asked).toBe(3);
  });

  test("a press that asks nothing never reaches the renderer", () => {
    let asked = 0;
    const focus = pressAskOf(() => {
      asked += 1;
      return 7;
    });

    focus.begin();
    focus.begin();
    focus.begin();
    expect(asked).toBe(0);
  });

  test("an answer of null is held like any other", () => {
    // A renderer too busy to answer says nothing, and nothing is an answer worth
    // holding: asking again inside the same press would only ask the busy thread
    // again and get the same silence.
    let asked = 0;
    const focus = pressAskOf<number | null>(() => {
      asked += 1;
      return null;
    });

    expect(focus.ask()).toBeNull();
    expect(focus.ask()).toBeNull();
    expect(asked).toBe(1);
  });

  test("an answer of zero is held like any other", () => {
    let asked = 0;
    const focus = pressAskOf<number | null>(() => {
      asked += 1;
      return 0;
    });

    expect(focus.ask()).toBe(0);
    expect(focus.ask()).toBe(0);
    expect(asked).toBe(1);
  });

  test("the renderer is asked once for a press that begins before it asks", () => {
    let asked = 0;
    const focus = pressAskOf(() => {
      asked += 1;
      return 1;
    });

    focus.begin();
    expect(focus.ask()).toBe(1);
    focus.begin();
    focus.begin();
    expect(focus.ask()).toBe(1);
    expect(asked).toBe(2);
  });
});
