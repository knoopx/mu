import { afterEach, describe, expect, test } from "vitest";
import { buildTheme } from "adwaita-gpuix";
import { inkColorOf, releaseAll } from "../../../../../test/harness";
import { logRow, plates, platesAround } from "../../../../../test/stage/log";
import { ran } from "../../../../../test/fixtures/turn";
import { bandFill, failureBandFill } from "../../lib/ui/theme";

afterEach(releaseAll);

const REASON = 'there is no command named "ls" in this environment';

// A snippet that stopped before it ran: the call answered, and what it answered
// with is the reason it did not. The band holds the words that were asked and
// that reason, and nothing pretending the pipeline produced a value.
const REFUSAL = ran(
  "n-refused",
  "nu",
  { snippet: "ls" },
  `The snippet did not run: ${REASON}`,
  0,
  {
    details: {
      status: "failed",
      kind: "nothing",
      steps: 0,
      rows: 0,
      shown: 0,
      head: [],
      cells: [],
      text: "",
      source: "",
      commands: ["where"],
      snippet: "ls",
      stages: [],
      error: REASON,
    },
  },
);

describe("a nu band whose snippet never ran", () => {
  test("the reason stands once, on a card of its own under the snippet", async () => {
    const screen = await logRow(REFUSAL);

    expect(screen.says(REASON)).toBe(true);
    expect(screen.mentions("no command named")).toBe(1);

    // Two cards, and no third plate pretending to hold a value.
    expect(plates(screen).length).toBe(2);
    expect(platesAround(screen, REASON).length).toBe(1);
  });

  test("the card wears the red, and the reason keeps the ink of the log", async () => {
    const t = buildTheme("nightsky", null);
    const screen = await logRow(REFUSAL);

    const card = platesAround(screen, REASON)[0]!;
    expect(card.element.style.backgroundColor).toBe(failureBandFill(t));

    const snippet = plates(screen).find(
      (plate) => plate.element.id !== card.element.id,
    )!;
    expect(snippet.element.style.backgroundColor).toBe(bandFill(t));

    // The red belongs to the card. The words on it are read, not shouted: they
    // stand in the ink the rest of the log is written in.
    expect(inkColorOf(screen, screen.ink(REASON))).not.toBe(
      t.color.functional.destructive,
    );
  });

  test("the header line says the run did not happen, and leaves why to the card", async () => {
    const screen = await logRow(REFUSAL);

    expect(screen.says("the snippet did not run")).toBe(true);
    expect(screen.mentions("no command named")).toBe(1);
  });
});
