import { beforeEach, describe, expect, test } from "bun:test";

import {
  forgetGhCredential,
  ghCredentialOf,
  signedInToGithub,
  type GhTokenRunner,
} from "./ghCredential";

const clock = (
  at = 0,
): { now: () => number; advance: (ms: number) => void } => {
  let atMs = at;
  return {
    now: () => atMs,
    advance: (ms: number) => {
      atMs += ms;
    },
  };
};

const cli = (
  token: string,
): {
  run: GhTokenRunner;
  asked: () => number;
  answers: (next: string) => void;
} => {
  let held = token;
  let times = 0;
  const run: GhTokenRunner = async () => {
    times += 1;
    return held;
  };
  return {
    run,
    asked: () => times,
    answers: (next: string) => {
      held = next;
    },
  };
};

beforeEach(() => {
  forgetGhCredential();
});

describe("ghCredentialOf", () => {
  test("the CLI is asked once, and the answer is kept for the window", async () => {
    const gh = cli("gho_stored");
    const time = clock();

    expect(await ghCredentialOf(gh.run, time.now)).toBe("gho_stored");
    expect(await ghCredentialOf(gh.run, time.now)).toBe("gho_stored");
    expect(gh.asked()).toBe(1);
  });

  test("a token stands long past the retry window an empty answer gets", async () => {
    const gh = cli("gho_stored");
    const time = clock();

    await ghCredentialOf(gh.run, time.now);
    time.advance(60 * 60 * 1000);

    expect(await ghCredentialOf(gh.run, time.now)).toBe("gho_stored");
    expect(gh.asked()).toBe(1);
  });

  test("two reads made at once are one CLI", async () => {
    const gh = cli("gho_stored");
    const time = clock();

    const [first, second] = await Promise.all([
      ghCredentialOf(gh.run, time.now),
      ghCredentialOf(gh.run, time.now),
    ]);

    expect(first).toBe("gho_stored");
    expect(second).toBe("gho_stored");
    expect(gh.asked()).toBe(1);
  });

  test("gh printing its token on a line is the token it printed", async () => {
    const gh = cli("gho_stored\n");
    expect(await ghCredentialOf(gh.run, Date.now)).toBe("gho_stored");
  });

  test("a machine with no gh is signed out, and nothing failed", async () => {
    const missing: GhTokenRunner = async () => {
      throw new Error("gh is not on PATH");
    };

    expect(await ghCredentialOf(missing, Date.now)).toBe("");
    expect(await signedInToGithub(missing)).toBe(false);
  });

  test("an unsigned machine is asked again once the person had the chance to sign in", async () => {
    const gh = cli("");
    const time = clock();

    expect(await ghCredentialOf(gh.run, time.now)).toBe("");

    gh.answers("gho_fresh");
    expect(await ghCredentialOf(gh.run, time.now)).toBe("");

    time.advance(31_000);
    expect(await ghCredentialOf(gh.run, time.now)).toBe("gho_fresh");
    expect(await signedInToGithub(gh.run)).toBe(true);
  });

  test("a credential GitHub refused is dropped, so the next read asks again", async () => {
    const gh = cli("gho_revoked");

    expect(await ghCredentialOf(gh.run, Date.now)).toBe("gho_revoked");
    expect(await ghCredentialOf(gh.run, Date.now)).toBe("gho_revoked");
    expect(gh.asked()).toBe(1);

    forgetGhCredential();
    gh.answers("gho_new");
    expect(await ghCredentialOf(gh.run, Date.now)).toBe("gho_new");
    expect(gh.asked()).toBe(2);
  });
});
