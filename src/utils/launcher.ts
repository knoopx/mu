import { spawn } from "node:child_process";

export type RunResult = { ok: true } | { ok: false; error: string };

export function runProgram(
  command: string,
  args: readonly string[],
  env?: NodeJS.ProcessEnv,
  capMs = 2_000,
): Promise<RunResult> {
  return new Promise<RunResult>((answered) => {
    let settled = false;
    const answer = (result: RunResult): void => {
      if (settled) return;
      settled = true;
      answered(result);
    };

    let child;
    try {
      child = spawn(command, [...args], {
        detached: true,
        stdio: "ignore",
        ...(env === undefined ? {} : { env }),
      });
    } catch (error) {
      answer({
        ok: false,
        error: `${command} could not be started — ${reasonOf(error)}`,
      });
      return;
    }

    const ceiling = setTimeout(() => {
      child.unref();
      answer({ ok: true });
    }, capMs);

    ceiling.unref?.();

    child.once("error", (error: Error) => {
      clearTimeout(ceiling);
      const code = (error as NodeJS.ErrnoException).code;
      answer({
        ok: false,
        error:
          code === "ENOENT"
            ? `${command} is not on the road`
            : `${command} could not be started — ${reasonOf(error)}`,
      });
    });
    child.once("close", (code: number | null) => {
      clearTimeout(ceiling);
      child.unref();
      answer(
        code === 0
          ? { ok: true }
          : {
              ok: false,
              error: `${command} refused it (exit ${String(code ?? "signal")})`,
            },
      );
    });
  });
}

function reasonOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export function spawnProgram(
  command: string,
  argument: string,
  env?: NodeJS.ProcessEnv,
): Promise<void> {
  return new Promise<void>((started, failed) => {
    const child = spawn(command, [argument], {
      detached: true,
      stdio: "ignore",
      ...(env === undefined ? {} : { env }),
    });
    child.once("error", (error: Error) => failed(error));
    child.once("spawn", () => {
      child.unref();
      started();
    });
  });
}

const LAUNCHERS = ["xdg-open", "open"];

export type LaunchResult = { ok: true } | { ok: false; error: string };

export async function launchDefaultApp(
  argument: string,
  env?: NodeJS.ProcessEnv,
): Promise<LaunchResult> {
  const attempted: string[] = [];

  for (const command of LAUNCHERS) {
    try {
      await spawnProgram(command, argument, env);
      return { ok: true };
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code;
      if (code !== "ENOENT") {
        const reason = error instanceof Error ? error.message : String(error);
        return {
          ok: false,
          error: `${command} could not be started — ${reason}`,
        };
      }
      attempted.push(command);
    }
  }

  return {
    ok: false,
    error: `no launcher available (${attempted.join(", ")} not found)`,
  };
}
