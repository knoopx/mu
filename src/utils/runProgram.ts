import { spawn } from "node:child_process";

export class ProgramMissingError extends Error {
  constructor(command: string) {
    super(`${command} is not on PATH`);
    this.name = "ProgramMissingError";
  }
}

export class ProgramCancelledError extends Error {
  constructor() {
    super("the call was cancelled");
    this.name = "ProgramCancelledError";
  }
}

export interface ProgramRun {
  command: string;
  args: readonly string[];

  subject: string;

  signal?: AbortSignal;
  timeoutMs?: number;

  maxOutputBytes?: number;

  /** The words written to stdin. With them the program is handed a stdin and
   * finds it closed when the words are done. */
  stdin?: string;
}

export interface ProgramOutput {
  stdout: string;
  stderr: string;

  code: number | null;
}

function runSignal(
  signal: AbortSignal | undefined,
  timeoutMs: number,
): AbortSignal {
  const timer = AbortSignal.timeout(timeoutMs);
  if (signal === undefined) return timer;
  if (signal.aborted) return signal;

  const controller = new AbortController();
  const abort = (): void => controller.abort();
  timer.addEventListener("abort", abort, { once: true });
  signal.addEventListener("abort", abort, { once: true });
  return controller.signal;
}

export function runProgram({
  command,
  args,
  subject,
  signal,
  timeoutMs = 60_000,
  maxOutputBytes = 4_000_000,
  stdin,
}: ProgramRun): Promise<ProgramOutput> {
  const run = runSignal(signal, timeoutMs);

  return new Promise<ProgramOutput>((resolve, reject) => {
    if (run.aborted) {
      reject(new ProgramCancelledError());
      return;
    }

    const child = spawn(command, [...args], {
      stdio: [stdin === undefined ? "ignore" : "pipe", "pipe", "pipe"],
      signal: run,
    });

    // A program that reads none of what it was handed did not fail: the words go
    // nowhere, and EPIPE off a closed stdin is not the run breaking.
    if (stdin !== undefined) {
      child.stdin?.on("error", () => {});
      child.stdin?.end(stdin);
    }

    let stdout = "";
    let stderr = "";
    let settled = false;

    const settle = (fn: () => void): void => {
      if (settled) return;
      settled = true;
      run.removeEventListener("abort", onAbort);
      fn();
    };

    const onAbort = (): void => {
      child.kill("SIGKILL");
      settle(() => reject(new ProgramCancelledError()));
    };

    child.stdout?.on("data", (chunk: Buffer) => {
      if (stdout.length > maxOutputBytes) return;
      stdout += chunk.toString("utf8");
    });

    child.stderr?.on("data", (chunk: Buffer) => {
      if (stderr.length < maxOutputBytes) stderr += chunk.toString("utf8");
    });

    child.on("error", (error: NodeJS.ErrnoException) => {
      settle(() =>
        reject(
          error.code === "ENOENT"
            ? new ProgramMissingError(command)
            : new Error(`${subject} could not run: ${error.message}`),
        ),
      );
    });

    child.on("close", (code) => {
      if (run.aborted) {
        settle(() => reject(new ProgramCancelledError()));
        return;
      }
      settle(() => resolve({ stdout, stderr, code }));
    });

    run.addEventListener("abort", onAbort, { once: true });
  });
}
