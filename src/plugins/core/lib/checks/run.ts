import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { promisify } from "node:util";

import { runtimeAt } from "../packages/runtime";
import { withoutMuLoaderEnv } from "../utils/loaderEnv";
import type { CheckRun } from "./types";

const pExecFile = promisify(execFile);

const MAX_BUFFER = 16 * 1024 * 1024;

export function toolArgvOf(cwd: string, binary: string): string[] {
  const local = join(cwd, "node_modules", ".bin", binary);
  if (existsSync(local)) return [local];
  return runtimeAt(cwd).toolOf(binary);
}

interface ExecFailure {
  stdout?: string;
  stderr?: string;
  code?: unknown;
  killed?: boolean;
  signal?: string;
}

export async function runCheck(
  binary: string,
  args: readonly string[],
  cwd: string,
  timeoutMs: number,
): Promise<CheckRun> {
  const argv = toolArgvOf(cwd, binary);
  const command = [...argv, ...args].join(" ");
  const base = { code: 1, text: "", timedOut: false, missing: false, command };

  try {
    const { stdout, stderr } = await pExecFile(
      argv[0] ?? binary,
      [...argv.slice(1), ...args],
      {
        cwd,
        maxBuffer: MAX_BUFFER,
        timeout: timeoutMs,
        env: withoutMuLoaderEnv({ ...process.env, NO_COLOR: "1" }),
      },
    );
    return { ...base, code: 0, text: `${stdout}\n${stderr}` };
  } catch (error: unknown) {
    const failed = error as ExecFailure;
    const text = `${failed.stdout ?? ""}\n${failed.stderr ?? ""}`.trim();

    if (failed.code === "ENOENT")
      return { ...base, text, missing: true, command };

    if (failed.killed === true || typeof failed.signal === "string")
      return { ...base, text, timedOut: true, command };

    const code = typeof failed.code === "number" ? failed.code : 1;
    return { ...base, code, text };
  }
}

export async function within<T>(
  work: Promise<T>,
  budgetMs: number,
): Promise<{ value: T; over: false } | { value: null; over: true }> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const budget = new Promise<"over">((done) => {
    timer = setTimeout(() => done("over"), budgetMs);

    timer.unref?.();
  });

  try {
    const settled = await Promise.race([
      work.then((value) => ({ value }) as { value: unknown }),
      budget.then(() => null),
    ]);
    if (settled === null) return { value: null, over: true };
    return { value: settled.value as T, over: false };
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}
