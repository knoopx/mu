import { describe, expect, test } from "vitest";

import {
  answerEndReading,
  endStandingAtRest,
  type EndStanding,
} from "./endReading";

// A figure is read off the boxes the rows are painted in, and asking for it is
// counted here: a turn that takes no figure at all is the whole of the point, so
// the tests read the count as much as the answer.
const figureOf = (
  atEnd: boolean,
): { figure: () => boolean; asked: () => number } => {
  let asked = 0;
  return { figure: () => ((asked += 1), atEnd), asked: () => asked };
};

const atRest = (): EndStanding => endStandingAtRest();

describe("a reading of where the log stands", () => {
  test("the log opens at its end, and the first reading is owed", () => {
    expect(atRest()).toEqual({ stood: true, owed: true });
  });

  test("a figure that agrees with the chip answers nothing", () => {
    const { figure, asked } = figureOf(true);
    const turn = answerEndReading(atRest(), figure);

    expect(turn.answer).toBeNull();
    expect(asked()).toBe(1);
    // The reading was owed and answered with nothing to say, so the next one is
    // owed too: a log that stands still keeps being read.
    expect(turn.standing).toEqual({ stood: true, owed: true });
  });

  test("a figure that disagrees answers, and arms the chip's own skip", () => {
    const { figure } = figureOf(false);
    const turn = answerEndReading(atRest(), figure);

    expect(turn.answer).toBe(false);
    expect(turn.standing).toEqual({ stood: false, owed: false });
  });

  test("the reading the chip's own move calls for is skipped, and no figure is taken", () => {
    const changed = answerEndReading(atRest(), figureOf(false).figure);
    const { figure, asked } = figureOf(true);

    const turn = answerEndReading(changed.standing, figure);

    // The chip moved to answer the last reading, so the boxes moved under it. The
    // figure it would be read off is not asked for at all.
    expect(asked()).toBe(0);
    expect(turn.answer).toBeNull();
    expect(turn.standing).toEqual({ stood: false, owed: true });
  });

  test("the skip is one reading long, and the one after it is weighed", () => {
    const changed = answerEndReading(atRest(), figureOf(false).figure);
    const skipped = answerEndReading(changed.standing, figureOf(true).figure);
    const { figure, asked } = figureOf(true);

    const turn = answerEndReading(skipped.standing, figure);

    expect(asked()).toBe(1);
    // The chip stands off the end and the figure now says the log stands at it:
    // the chip shows itself again, and the reading after that one is its echo.
    expect(turn.answer).toBe(true);
    expect(turn.standing).toEqual({ stood: true, owed: false });
  });

  test("a reading that agrees with the chip leaves the next reading owed", () => {
    // A log that stands still is read again on every run: the figure agrees, so
    // nothing is answered and nothing is skipped, and the next move is weighed.
    const { figure, asked } = figureOf(true);
    const first = answerEndReading(atRest(), figure);
    const second = answerEndReading(first.standing, figure);

    expect(asked()).toBe(2);
    expect(second.answer).toBeNull();
    expect(second.standing).toEqual({ stood: true, owed: true });
  });

  test("a change of chip is answered once, and the run after it takes no reading", () => {
    let standing = atRest();
    let answers = 0;
    let asked = 0;
    // The log stands off its end for the whole of it.
    const figure = (): boolean => ((asked += 1), false);

    // The figure says no and the chip says yes: the chip hides itself.
    const first = answerEndReading(standing, figure);
    standing = first.standing;
    if (first.answer !== null) answers += 1;

    // Hiding the chip moved the boxes, so this run is the chip's own echo.
    const echo = answerEndReading(standing, figure);
    standing = echo.standing;
    if (echo.answer !== null) answers += 1;

    // The reading after the echo weighs a figure the chip now stands by.
    const settled = answerEndReading(standing, figure);
    standing = settled.standing;
    if (settled.answer !== null) answers += 1;

    // One answer for the one change, and the echo answered nothing: the chip and
    // the reading never traded places, which is what ran React to its limit.
    expect(answers).toBe(1);
    expect(asked).toBe(2);
    expect(standing).toEqual({ stood: false, owed: true });
  });

  test("the standing a turn leaves is never the one it was given", () => {
    const given = atRest();
    const turn = answerEndReading(given, figureOf(true).figure);

    // Nothing answered, and nothing owed changed: the same shape, but not the same
    // object, so a caller holding the old one keeps what it read.
    expect(turn.standing).not.toBe(given);
    expect(turn.standing).toEqual(given);
  });
});
