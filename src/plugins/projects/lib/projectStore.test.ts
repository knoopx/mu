import { expect, test } from "vitest";
import { mkdirSync, utimesSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { FAKE_AGENT, FAKE_TMP } from "../../../../test/disk";
import { SESSIONS_DIR_NAME } from "../constants";
import {
  decodeSessionFolder,
  projectsFromSessions,
  scanProjectFolders,
  sessionsRoot,
} from "./projectStore";

// The folders are held on the in-memory disk, and the agent folder is the one
// every test run points at, so the scan reads them with its own filesystem
// calls and nothing is ever written to the machine that runs the test.
const AGENT_DIR = FAKE_AGENT;
const SESSIONS_DIR = join(AGENT_DIR, SESSIONS_DIR_NAME);

let made = 0;

function store(): { root: string; cwd: (name: string) => string } {
  made += 1;
  const root = join(FAKE_TMP, `projects-${String(made)}`);
  return {
    root,
    cwd: (name: string): string => {
      const path = join(root, "work", name);
      mkdirSync(path, { recursive: true });
      return path;
    },
  };
}

function session(
  root: string,
  folder: string,
  file: string,
  cwd: string | undefined,
  touchedSeconds: number,
): void {
  const dir = join(root, folder);
  mkdirSync(dir, { recursive: true });
  const header: Record<string, unknown> = {
    type: "session",
    id: file,
    version: 3,
    timestamp: new Date(touchedSeconds * 1000).toISOString(),
  };
  if (cwd !== undefined) header.cwd = cwd;
  const path = join(dir, `${file}.jsonl`);
  writeFileSync(path, `${JSON.stringify(header)}\n`);
  utimesSync(path, touchedSeconds, touchedSeconds);
}

test("a session folder is a project, named by the cwd its newest header says", () => {
  const { root, cwd } = store();
  const one = cwd("one");
  session(root, "--work-one--", "old", one, 1_000);
  session(root, "--work-one--", "new", one, 2_000);

  const projects = projectsFromSessions(root);

  expect(projects.length).toBe(1);
  expect(projects[0]?.path).toBe(one);
  expect(projects[0]?.name).toBe("one");

  expect(projects[0]?.sessions).toBe(2);
  expect(projects[0]?.lastUsedMs).toBe(2_000_000);
});

test("the newest session decides the recency, and the list is newest first", () => {
  const { root, cwd } = store();
  const old = cwd("old");
  const recent = cwd("recent");
  session(root, "--work-old--", "a", old, 1_000);
  session(root, "--work-old--", "b", old, 1_500);
  session(root, "--work-recent--", "c", recent, 5_000);

  expect(projectsFromSessions(root).map((p) => p.name)).toEqual([
    "recent",
    "old",
  ]);
});

test("a folder with no session in it is not a project", () => {
  const { root, cwd } = store();
  cwd("empty");
  mkdirSync(join(root, "--work-empty--"), { recursive: true });
  session(root, "--work-real--", "a", cwd("real"), 1_000);

  expect(projectsFromSessions(root).map((p) => p.name)).toEqual(["real"]);
});

test("a project that was deleted off the disk is not offered", () => {
  const { root } = store();
  session(root, "--gone--", "a", join(root, "gone"), 1_000);
  session(root, "--still-here--", "a", join(root, "still-here"), 900);
  mkdirSync(join(root, "still-here"), { recursive: true });

  expect(projectsFromSessions(root).map((p) => p.name)).toEqual(["still-here"]);
});

test("two folders spelling one path are one project with both histories", () => {
  const { root, cwd } = store();
  const path = cwd("shared");
  session(root, "--work-shared--", "a", path, 1_000);
  session(root, "--work-shared-copy--", "b", path, 3_000);

  const projects = projectsFromSessions(root);
  expect(projects.length).toBe(1);
  expect(projects[0]?.sessions).toBe(2);
  expect(projects[0]?.lastUsedMs).toBe(3_000_000);
});

test("a header with no cwd falls back to the folder's own spelling", () => {
  const { root } = store();

  session(root, "--tmp-app-plain--", "a", undefined, 1_000);

  const projects = projectsFromSessions(root, () => true);
  expect(projects.map((p) => p.path)).toEqual(["/tmp/app/plain"]);
  expect(projects[0]?.name).toBe("plain");
});

test("a path the disk no longer holds is dropped, whatever the header said", () => {
  const { root, cwd } = store();
  session(root, "--work-vanished--", "a", cwd("vanished"), 1_000);

  expect(projectsFromSessions(root, () => false)).toEqual([]);
});

test("a store that is not there answers with nothing rather than a crash", () => {
  expect(projectsFromSessions(join(FAKE_TMP, "no-such-store"))).toEqual([]);
});

test("the panel walks pi's own store, at pi's own path under its agent dir", () => {
  const { cwd } = store();
  const named = cwd("named");
  session(SESSIONS_DIR, "--work-named--", "a", named, 1_000);

  expect(sessionsRoot()).toBe(SESSIONS_DIR);
  expect(scanProjectFolders().map((project) => project.path)).toEqual([named]);
});

test("the folder name decodes only where it cannot lie", () => {
  expect(decodeSessionFolder("--home-me-Projects-app--")).toBe(
    "/home/me/Projects/app",
  );
  expect(decodeSessionFolder("--")).toBe(null);
});
