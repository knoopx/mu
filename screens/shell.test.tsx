import { expect } from "bun:test";
import { WINDOW, frame, screenTest, waitInk, window } from "./rig";
import { pickMode } from "../src/plugins/core/lib/composer/mode";
import { AGENT_JOB_ITEMS } from "../src/plugins/core/test/fixtures/agent-jobs";
import { bashRun, min } from "../test/fixtures/turn";
import { SHELL_LINES, stageShellHistory } from "../test/fixtures/shellHistory";

const PANEL_TEST = SHELL_LINES[1]!.command;

const PANEL_ANSWER = [
  "src/plugins/core/test/panels.test.tsx:",
  "(pass) a panel asks for the slots it draws [14.20ms]",
  "(pass) the hint bar stands under the last row, not over it [9.10ms]",
  "(pass) a six-row panel fits the band it was given [7.40ms]",
  "(pass) the wide panel keeps its own keys [6.80ms]",
  "",
  " 4 pass",
  " 0 fail",
  " 28 expect() calls",
  "Ran 4 tests across 1 file. [236.00ms]",
].join("\n");

screenTest(
  "the shell band: the line about to run, the lines this folder ran, and one answer in the log",
  async () => {
    // The band keeps the command lines this folder ran, and the log keeps the
    // answer of the one that ran last. Both stand in the same window, which is
    // the whole point of the mode: the run is part of the conversation.
    stageShellHistory();

    const screen = await window({
      items: [
        ...AGENT_JOB_ITEMS,
        bashRun("b-run-panels", PANEL_TEST, PANEL_ANSWER, 0, min(9)),
      ],
      mode: pickMode("shell", PANEL_TEST),
    });

    await waitInk(screen, "4 pass");

    // The line being typed stands at the top of the list with its chip, and the
    // older lines follow it with the age of each.
    expect(screen.says("Run")).toBe(true);
    expect(screen.says(PANEL_TEST)).toBe(true);
    expect(screen.says("jj diff --stat")).toBe(true);
    expect(screen.says("trash scratch/panel-rows.ts")).toBe(true);
    expect(screen.says("5 of 5 commands")).toBe(true);

    // The answer the last line gave is a row of the log, with its exit code.
    expect(screen.says("4 pass")).toBe(true);
    expect(screen.says("exit")).toBe(true);

    await frame("shell", screen, WINDOW);
  },
);
