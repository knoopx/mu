import type { TranscriptItem } from "../../../core/lib/agent/transcriptState";
import {
  answer,
  ran,
  usage,
  userTurn,
} from "../../../../../test/fixtures/turn";

const FOLDERS = [
  "atlas/   beacon/   cinder/  delta/   ember/   foundry/",
  "grove/   harbor/   indigo/  jigsaw/  kiln/    lattice/",
  "mu/",
].join("\n");

export const PROJECT_SWITCH_ITEMS: TranscriptItem[] = [
  userTurn(
    "u-switch",
    "there are a dozen folders under work and I keep losing which one a name lives in. mu knows where I have already worked, right. show me that list, not the disk",
    0,
  ),
  ran("c-folders", "bash", { command: "ls ~/work" }, FOLDERS, 1_200),
  {
    ...answer(
      "a-switch",
      [
        "The disk is the worse question, because it holds folders you have never opened. The list above the composer is mu's own record of runs, every folder with a run behind it, newest work first, so `mu` stands at the top and `jigsaw` is where you left it a week ago.",
        "",
        "Each row says the folder, the folder it sits in, how many windows wait there and how long ago this app last worked there. A pick opens a new window at that folder, because a mu window is one working directory and never moves under you.",
      ].join("\n"),
      {
        reasoning:
          "The person asked for what mu knows rather than what the disk holds, so the answer names the store the panel reads and what a row says.",
      },
    ),
    usage: usage(7_100, 420, 0, 0, 1),
  },
];
