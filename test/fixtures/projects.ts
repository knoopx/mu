import { mock } from "bun:test";
import { homedir } from "node:os";
import { basename } from "node:path";
import * as projectStore from "../../src/plugins/projects/lib/projectStore";
import type { ProjectFolder } from "../../src/plugins/projects/types";

interface SceneProject {
  path: string;

  sessions: number;

  ageMin: number;
}

// The panel shortens a path only under the home the running machine has, so the
// invented folders stand under that home: the row reads `~/work`, and the disk of
// the machine that runs the test never reaches the screen.
const HOME = process.env["HOME"] ?? homedir();

/** A made-up workspace, so a screen never prints the disk of the machine that
 *  runs the test: every folder below is invented. */
const SCENE_PROJECTS: SceneProject[] = [
  { path: `${HOME}/work/mu`, sessions: 41, ageMin: 0.5 },
  { path: `${HOME}/work/atlas`, sessions: 6, ageMin: 100 },
  { path: `${HOME}/work/beacon`, sessions: 24, ageMin: 115 },
  { path: `${HOME}/work/cinder`, sessions: 12, ageMin: 180 },
  { path: `${HOME}/work/delta`, sessions: 3, ageMin: 1_080 },
  { path: `${HOME}/.pi`, sessions: 12, ageMin: 3_020 },
  { path: `${HOME}/work/ember`, sessions: 2, ageMin: 3_100 },
  { path: `${HOME}/work/foundry`, sessions: 3, ageMin: 3_240 },
  { path: `${HOME}/work/grove`, sessions: 4, ageMin: 4_500 },
  { path: `${HOME}/work/harbor`, sessions: 2, ageMin: 8_400 },
  { path: `${HOME}/work/indigo`, sessions: 1, ageMin: 7_900 },
  { path: `${HOME}/work/jigsaw`, sessions: 9, ageMin: 9_000 },
  { path: `${HOME}/work/kiln`, sessions: 1, ageMin: 11_800 },
  { path: `${HOME}/work/lattice`, sessions: 5, ageMin: 13_000 },
];

export function sceneProjectFolders(): ProjectFolder[] {
  const now = Date.now();
  return SCENE_PROJECTS.map((project) => ({
    path: project.path,
    name: basename(project.path),
    sessions: project.sessions,
    lastUsedMs: now - project.ageMin * 60_000,
  }));
}

export function stubProjectFolders(): void {
  mock.module("../../src/plugins/projects/lib/projectStore", () => ({
    ...projectStore,
    scanProjectFolders: sceneProjectFolders,
  }));
}
