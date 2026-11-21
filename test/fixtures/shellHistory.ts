import { writeFileSync } from "node:fs";
import {
  muDir,
  muPathUnder,
  muStateDir,
} from "../../src/plugins/core/lib/utils/paths";

const INDENT = 2;

/**
 * The command lines a worked folder has run through the shell band, newest
 * first, and how many minutes ago each one ran.
 *
 * The band lists these so an old line can be run again, and the picture shows
 * a band that was used rather than one waiting to be typed at.
 */
export const SHELL_LINES: readonly { command: string; ago: number }[] = [
  { command: "bun run typecheck", ago: 2 },
  { command: "bun test src/plugins/core/test/panels.test.tsx", ago: 18 },
  { command: "jj diff --stat", ago: 63 },
  { command: "trash scratch/panel-rows.ts", ago: 190 },
  { command: "bun test src/plugins/core/test/panelHeight.test.ts", ago: 1_450 },
];

/** Writes the store the shell band reads, in the state folder the tests use. */
export function stageShellHistory(folder: string = process.cwd()): string {
  muDir(muStateDir());
  const path = muPathUnder(muStateDir(), "shell.json");
  const now = Date.now();

  writeFileSync(
    path,
    `${JSON.stringify(
      {
        folders: {
          [folder]: SHELL_LINES.map((line) => ({
            command: line.command,
            ts: now - line.ago * 60_000,
          })),
        },
      },
      null,
      INDENT,
    )}\n`,
    "utf8",
  );
  return path;
}
