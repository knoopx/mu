import { runProgram } from "../../../utils/runProgram";

export type GhTokenRunner = () => Promise<string>;

const GH_TOKEN_TIMEOUT_MS = 5_000;

const GH_TOKEN_MAX_BYTES = 4_096;

const GH_TOKEN_EMPTY_RETRY_MS = 30_000;

export const ghCliToken: GhTokenRunner = async () => {
  const run = await runProgram({
    command: "gh",
    args: ["auth", "token"],
    subject: "the gh CLI's stored token",
    timeoutMs: GH_TOKEN_TIMEOUT_MS,
    maxOutputBytes: GH_TOKEN_MAX_BYTES,
  });
  return run.code === 0 ? run.stdout.trim() : "";
};

interface Held {
  token: string;
  askedAt: number;
}

let held: Held | null = null;

let asking: Promise<string> | null = null;

const stands = (answer: Held, now: number): boolean =>
  answer.token !== "" || now - answer.askedAt < GH_TOKEN_EMPTY_RETRY_MS;

async function askedOf(run: GhTokenRunner, now: () => number): Promise<string> {
  let token = "";
  try {
    token = (await run()).trim();
  } catch {
    token = "";
  }
  held = { token, askedAt: now() };
  return token;
}

export async function ghCredentialOf(
  run: GhTokenRunner = ghCliToken,
  now: () => number = Date.now,
): Promise<string> {
  if (held !== null && stands(held, now())) return held.token;
  if (asking === null)
    asking = askedOf(run, now).finally(() => {
      asking = null;
    });
  return asking;
}

export const signedInToGithub = async (
  run: GhTokenRunner = ghCliToken,
): Promise<boolean> => (await ghCredentialOf(run)) !== "";

export function forgetGhCredential(): void {
  held = null;
  asking = null;
}
