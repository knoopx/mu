import { readFileSync, statSync, writeFileSync } from "node:fs";
import { Listeners, type Listener } from "../../core/lib/utils/observer";
import { muDir, muPathUnder, muStateDir } from "../../core/lib/utils/paths";
import { SHELL_HISTORY_CAP } from "../constants";
import type { ShellRun } from "../types";

const HISTORY_FILE = "shell.json";

const INDENT = 2;

const NO_RUNS: readonly ShellRun[] = [];

const historyPath = (env: NodeJS.ProcessEnv = process.env): string =>
  muPathUnder(muStateDir(env), HISTORY_FILE);

const stampOf = (path: string): number => {
  try {
    return statSync(path).mtimeMs;
  } catch {
    return 0;
  }
};

interface ShellHistoryFile {
  folders?: unknown;
}

const runOf = (raw: unknown): ShellRun | null => {
  const entry = raw as { command?: unknown; ts?: unknown } | null;
  if (typeof entry?.command !== "string") return null;
  const command = entry.command.trim();
  if (command === "") return null;
  const ts =
    typeof entry.ts === "number" && Number.isFinite(entry.ts) ? entry.ts : 0;
  return { command, ts };
};

/**
 * The command lines this app has run, kept per folder and newest first.
 *
 * The store is a memory of what was typed, not a second record of what
 * happened: every run's answer lives in the conversation log, and the store
 * only holds the line and when it ran, so an old one can be run again.
 *
 * The file is read again whenever its stamp moves, so a second window on the
 * same folder sees the lines the first one ran.
 */
export class ShellHistory {
  private listeners = new Listeners();
  private env: NodeJS.ProcessEnv;
  private path: string;
  private stamp: number;
  private byFolder: Map<string, ShellRun[]>;
  private snapshot: Map<string, ShellRun[]>;

  constructor(env: NodeJS.ProcessEnv = process.env) {
    this.env = env;
    this.path = historyPath(env);
    this.stamp = stampOf(this.path);
    this.byFolder = readFolders(this.path);
    this.snapshot = new Map(this.byFolder);
  }

  subscribe = (listener: Listener): (() => void) =>
    this.listeners.subscribe(listener);

  getSnapshot = (): Map<string, ShellRun[]> => this.snapshot;

  /** The lines one folder has run, newest first. */
  of(folder: string): readonly ShellRun[] {
    this.refresh();
    return this.byFolder.get(folder) ?? NO_RUNS;
  }

  /** Keeps one line for the folder, and drops the oldest past the cap. */
  record(folder: string, command: string): void {
    const line = command.trim();
    if (line === "") return;
    this.refresh();

    const kept: ShellRun[] = [
      { command: line, ts: Date.now() },
      ...(this.byFolder.get(folder) ?? NO_RUNS).filter(
        (run) => run.command !== line,
      ),
    ].slice(0, SHELL_HISTORY_CAP);

    const next = new Map(this.byFolder);
    next.set(folder, kept);
    this.commit(next);
  }

  drop(folder: string, command: string): boolean {
    this.refresh();

    const lines = this.byFolder.get(folder) ?? NO_RUNS;
    const kept = lines.filter((run) => run.command !== command);
    if (kept.length === lines.length) return false;

    const next = new Map(this.byFolder);
    if (kept.length === 0) next.delete(folder);
    else next.set(folder, kept);
    this.commit(next);
    return true;
  }

  private commit(folders: Map<string, ShellRun[]>): void {
    this.byFolder = folders;
    this.snapshot = folders;
    saveFolders(folders, this.env);
    this.stamp = stampOf(this.path);
    this.listeners.notify();
  }

  /** Takes the file back when another window, or a fixture, wrote it. */
  private refresh(): void {
    const path = historyPath(this.env);
    const stamp = stampOf(path);
    if (path === this.path && stamp === this.stamp) return;
    this.path = path;
    this.stamp = stamp;
    this.byFolder = readFolders(path);
    this.snapshot = new Map(this.byFolder);
  }
}

function readFolders(path: string): Map<string, ShellRun[]> {
  const found = new Map<string, ShellRun[]>();
  let raw: unknown;
  try {
    raw = JSON.parse(readFileSync(path, "utf8")) as unknown;
  } catch {
    return found;
  }

  const folders = (raw as ShellHistoryFile | null)?.folders;
  if (folders === null || typeof folders !== "object") return found;

  for (const [folder, lines] of Object.entries(
    folders as Record<string, unknown>,
  )) {
    if (!Array.isArray(lines)) continue;
    const runs = lines
      .map(runOf)
      .filter((run): run is ShellRun => run !== null)
      .sort((a, b) => b.ts - a.ts)
      .slice(0, SHELL_HISTORY_CAP);
    if (runs.length > 0) found.set(folder, runs);
  }
  return found;
}

function saveFolders(
  folders: ReadonlyMap<string, readonly ShellRun[]>,
  env: NodeJS.ProcessEnv,
): void {
  try {
    muDir(muStateDir(env));
    writeFileSync(
      historyPath(env),
      `${JSON.stringify(
        {
          folders: Object.fromEntries(
            [...folders].map(([folder, runs]) => [folder, runs]),
          ),
        },
        null,
        INDENT,
      )}\n`,
      "utf8",
    );
  } catch {
    // The run already reached the log, so a store that cannot be written only
    // loses the recall of the line.
  }
}

export const shellHistory = new ShellHistory();
