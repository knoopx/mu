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

export function spawnWindowIn(
  cwd: string,
): Promise<{ ok: true; cwd: string } | { ok: false; error: string }> {
  const { cmd, args, env } = appLaunch();
  return new Promise((settled) => {
    const child = spawn(cmd, args, {
      cwd,
      env,
      detached: true,
      stdio: "ignore",
    });
    child.once("error", (err: Error) =>
      settled({
        ok: false,
        error: err instanceof Error ? err.message : String(err),
      }),
    );
    child.once("spawn", () => {
      child.unref();
      settled({ ok: true, cwd });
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
