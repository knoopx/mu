import { describe, expect, test } from "bun:test";

import {
  cleanTerminalText,
  splitIncompleteTerminalSuffix,
  stripTerminalSequences,
  terminalChunkCleaner,
} from "./strip";

const GREEN = "\x1b[32m";
const RESET = "\x1b[0m";

describe("terminal sequences", () => {
  test("a coloured line is drawn as its words", () => {
    expect(stripTerminalSequences(`${GREEN}passed${RESET}`)).toBe("passed");
  });

  test("a cursor move and a title are drawn as nothing", () => {
    expect(stripTerminalSequences("\x1b]0;a title\x07\x1b[2Jhello")).toBe(
      "hello",
    );
  });

  test("a bar that rewrote its line leaves one line, and no control characters", () => {
    // The carriage returns go, the newline stays, and the stray bytes with them.
    expect(cleanTerminalText("one\r\ntwo\r50%\x00done\x07")).toBe(
      "one\ntwo50%done",
    );
  });
});

describe("a sequence cut by a chunk boundary", () => {
  test("a half CSI is held until the rest arrives", () => {
    expect(splitIncompleteTerminalSuffix("ok\x1b[3")).toEqual({
      safe: "ok",
      pending: "\x1b[3",
    });
  });

  test("a whole CSI is not held", () => {
    expect(splitIncompleteTerminalSuffix("ok\x1b[31m").pending).toBe("");
  });

  test("a half OSC is held, and a closed one is not", () => {
    expect(splitIncompleteTerminalSuffix("a\x1b]0;ti").pending).toBe(
      "\x1b]0;ti",
    );
    expect(splitIncompleteTerminalSuffix("a\x1b]0;ti\x07").pending).toBe("");
  });

  test("a lone escape at the end is held", () => {
    expect(splitIncompleteTerminalSuffix("done\x1b").pending).toBe("\x1b");
  });

  test("text with no escape in it answers itself", () => {
    expect(splitIncompleteTerminalSuffix("just words")).toEqual({
      safe: "just words",
      pending: "",
    });
  });
});

describe("the cleaner a stream passes through", () => {
  const drain = (chunks: readonly string[]): string[] => {
    const cleaner = terminalChunkCleaner();
    return chunks.map((chunk) => cleaner.push(chunk));
  };

  test("chunks cut through a sequence still answer one clean line", () => {
    const cleaner = terminalChunkCleaner();

    const heard = [
      cleaner.push("12 "),
      cleaner.push(`${GREEN}`),
      cleaner.push("pass"),
      cleaner.push(`${RESET}ed`),
      cleaner.flush(),
    ];

    expect(heard.join("")).toBe("12 passed");
    expect(heard.some((text) => text.includes("\x1b"))).toBe(false);
  });

  test("a sequence split mid-number is held and then read as one", () => {
    const heard = drain(["built \x1b[3", "1mdone\x1b[0m"]);

    expect(heard[0]).toBe("built ");
    expect(heard[1]).toBe("done");
  });

  test("a sequence longer than the hold is not waited for any longer", () => {
    // A program that opened a sequence and never closed it holds the row one
    // bounded window, not the whole run.
    const heard = drain(["\x1b[" + "x".repeat(400)]);

    // The introducer and the byte that followed it read as one sequence, and the
    // rest of the run stands as text.
    expect(heard[0]).toBe("x".repeat(399));
    expect(heard[0].includes("\x1b")).toBe(false);
  });

  test("a finished flush adds nothing when every sequence closed", () => {
    const cleaner = terminalChunkCleaner();
    cleaner.push(`${GREEN}built${RESET}`);

    expect(cleaner.flush()).toBe("");
  });
});
