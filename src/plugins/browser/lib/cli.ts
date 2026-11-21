import { execFile } from "node:child_process";
import { promisify } from "node:util";

import { withoutMuLoaderEnv } from "../../core/lib/utils/loaderEnv";
import { MAX_COMMAND_OUTPUT_BYTES } from "../constants";
import type { CommandOutcome } from "../types";

const pExecFile = promisify(execFile);

export interface RunRequest {
  binary: string;
  args: readonly string[];
  timeoutMs: number;
  cwd?: string;
}

interface ExecFailure {
  code?: unknown;
  stdout?: string;
  stderr?: string;
  killed?: boolean;
  signal?: string | null;
}

const EMPTY: CommandOutcome = {
  stdout: "",
  stderr: "",
  code: 1,
  missing: false,
  timedOut: false,
};

function outcomeOfFailure(failed: ExecFailure): CommandOutcome {
  return {
    stdout: failed.stdout ?? "",
    stderr: failed.stderr ?? "",
    code: typeof failed.code === "number" ? failed.code : 1,
    missing: failed.code === "ENOENT",
    timedOut: failed.killed === true || typeof failed.signal === "string",
  };
}

export async function runCommand(request: RunRequest): Promise<CommandOutcome> {
  try {
    const { stdout, stderr } = await pExecFile(
      request.binary,
      [...request.args],
      {
        cwd: request.cwd ?? process.cwd(),
        maxBuffer: MAX_COMMAND_OUTPUT_BYTES,
        timeout: request.timeoutMs,
        env: withoutMuLoaderEnv({ ...process.env, NO_COLOR: "1" }),
      },
    );
    return { stdout, stderr, code: 0, missing: false, timedOut: false };
  } catch (error: unknown) {
    return { ...EMPTY, ...outcomeOfFailure(error as ExecFailure) };
  }
}
