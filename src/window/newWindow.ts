import { spawn } from "node:child_process";
import { resolve } from "node:path";
import { withMuLoaderEnv } from "../plugins/core/lib/utils/loaderEnv";

const ENTRY_PATTERN = /\.(?:tsx|ts|jsx|js|mjs|cjs)$/;

export interface AppLaunch {
  cmd: string;
  args: string[];
  env: NodeJS.ProcessEnv;
}

function appLaunch(): AppLaunch {
  const argv = process.argv.slice(1);
  const idx = argv.findIndex(
    (arg) => !arg.startsWith("-") && ENTRY_PATTERN.test(arg),
  );
  // The words that start another mu. When argv names an entry file, this is
  // a source run: the entry of mu, made absolute so the folder the child starts
  // in cannot move it. When argv names no entry, this process is itself the
  // whole launch — a `bun build --compile` binary — so nothing goes after it.
  // "run" and "dev" are words for bun, and the child this starts is mu.
  const args =
    idx === -1
      ? []
      : [
          resolve(process.cwd(), argv[idx] as string),
          ...argv.slice(idx + 1).filter((arg) => !arg.startsWith("-")),
        ];

  const env: NodeJS.ProcessEnv = withMuLoaderEnv({ ...process.env });

  return { cmd: process.execPath, args, env };
}

export interface NewWindowResult {
  cmd: string;
  args: string[];
  cwd: string;
}

export const WINDOW_SPAWN_CAP_MS = 2_000;

export interface SpawnedWindow {
  unref(): void;
  once(event: string, handler: (...args: never[]) => void): void;
}

export type WindowSpawner = (
  cmd: string,
  args: string[],
  options: { cwd: string; env: NodeJS.ProcessEnv },
) => SpawnedWindow;

const spawnWindowProcess: WindowSpawner = (cmd, args, options) =>
  spawn(cmd, args, { ...options, detached: true, stdio: "ignore" });

export function spawnWindowIn(
  cwd: string,
  spawner: WindowSpawner = spawnWindowProcess,
): Promise<{ ok: true; cwd: string } | { ok: false; error: string }> {
  const { cmd, args, env } = appLaunch();
  return new Promise((settled) => {
    let answered = false;
    const answer = (
      result: { ok: true; cwd: string } | { ok: false; error: string },
    ): void => {
      if (answered) return;
      answered = true;
      settled(result);
    };
    let child;
    try {
      child = spawner(cmd, args, { cwd, env });
    } catch (error) {
      answer({
        ok: false,
        error: error instanceof Error ? error.message : String(error),
      });
      return;
    }
    // The events answer when they come. A spawn that reports neither still
    // started, so the wait is capped rather than left open — the road
    // runProgram walks — and a child that dies at once says so through its
    // exit, instead of the panel waiting on silence.
    const ceiling = setTimeout(() => {
      child.unref();
      answer({ ok: true, cwd });
    }, WINDOW_SPAWN_CAP_MS);
    ceiling.unref?.();
    child.once("error", (err: Error) => {
      clearTimeout(ceiling);
      answer({
        ok: false,
        error: err instanceof Error ? err.message : String(err),
      });
    });
    child.once("spawn", () => {
      clearTimeout(ceiling);
      child.unref();
      answer({ ok: true, cwd });
    });
    child.once("close", (code: number | null) => {
      clearTimeout(ceiling);
      child.unref();
      answer(
        code === 0
          ? { ok: true, cwd }
          : {
              ok: false,
              error: `the new window refused it (exit ${String(code ?? "signal")})`,
            },
      );
    });
  });
}

export function spawnNewWindow(
  onError?: (message: string) => void,
): NewWindowResult {
  const { cmd, args, env } = appLaunch();
  const cwd = process.cwd();
  const child = spawn(cmd, args, { cwd, env, detached: true, stdio: "ignore" });
  child.on("error", (err) =>
    onError?.(err instanceof Error ? err.message : String(err)),
  );
  child.unref();
  return { cmd, args, cwd };
}
