import { fakeDisk } from "../../../../test/disk";
import { describe, expect, test } from "vitest";
import { readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { SHELL_HISTORY_CAP } from "../constants";
import { ShellHistory } from "./history";

const stateEnv = (): { XDG_STATE_HOME: string } => ({
  XDG_STATE_HOME: fakeDisk.folder("mu-shell-store"),
});

const storePath = (env: { XDG_STATE_HOME: string }): string =>
  join(env.XDG_STATE_HOME, "mu", "shell.json");

const linesOf = (store: ShellHistory, folder: string): string[] =>
  store.of(folder).map((run) => run.command);

describe("the shell history", () => {
  test("the line just run stands first, and each folder keeps its own", () => {
    const store = new ShellHistory(stateEnv());

    store.record("/work/mu", "bun test");
    store.record("/work/mu", "jj diff --stat");
    store.record("/work/other", "bun run dev");

    expect(linesOf(store, "/work/mu")).toEqual(["jj diff --stat", "bun test"]);
    expect(linesOf(store, "/work/other")).toEqual(["bun run dev"]);
  });

  test("a line run twice is kept once, at the top with its new age", () => {
    const store = new ShellHistory(stateEnv());

    store.record("/work/mu", "bun test");
    store.record("/work/mu", "jj diff --stat");
    store.record("/work/mu", "bun test");

    expect(linesOf(store, "/work/mu")).toEqual(["bun test", "jj diff --stat"]);
  });

  test("a dropped line leaves its folder's list, and its neighbours keep their order", () => {
    const env = stateEnv();
    const store = new ShellHistory(env);

    store.record("/work/mu", "bun test");
    store.record("/work/mu", "jj diff --stat");
    store.record("/work/other", "bun test");

    let repaints = 0;
    const stop = store.subscribe(() => {
      repaints += 1;
    });

    expect(store.drop("/work/mu", "bun test")).toBe(true);
    expect(repaints).toBe(1);
    stop();

    expect(linesOf(store, "/work/mu")).toEqual(["jj diff --stat"]);
    expect(linesOf(store, "/work/other")).toEqual(["bun test"]);

    const written = new ShellHistory(env);
    expect(linesOf(written, "/work/mu")).toEqual(["jj diff --stat"]);
  });

  test("the last line out of a folder takes the folder out of the file", () => {
    const env = stateEnv();
    const store = new ShellHistory(env);

    store.record("/work/mu", "jj log");
    expect(store.drop("/work/mu", "jj log")).toBe(true);

    expect(store.of("/work/mu")).toEqual([]);
    const file = JSON.parse(readFileSync(storePath(env), "utf8")) as {
      folders: Record<string, unknown>;
    };
    expect(file.folders).toEqual({});
  });

  test("a line the folder never ran stays, and the store says it did not go", () => {
    const store = new ShellHistory(stateEnv());

    store.record("/work/mu", "bun test");

    expect(store.drop("/work/mu", "jj diff")).toBe(false);
    expect(store.drop("/work/other", "bun test")).toBe(false);
    expect(linesOf(store, "/work/mu")).toEqual(["bun test"]);
  });

  test("the store stops at its cap, and the oldest line goes", () => {
    const store = new ShellHistory(stateEnv());

    for (let at = 0; at <= SHELL_HISTORY_CAP; at++)
      store.record("/work/mu", `cmd ${String(at)}`);

    const kept = linesOf(store, "/work/mu");
    expect(kept.length).toBe(SHELL_HISTORY_CAP);
    expect(kept[0]).toBe(`cmd ${String(SHELL_HISTORY_CAP)}`);
    expect(kept).not.toContain("cmd 0");
  });

  test("the store is written to the state folder, and read back whole", () => {
    const env = stateEnv();
    const store = new ShellHistory(env);

    store.record("/work/mu", "jj log -r main --limit 4");

    const later = new ShellHistory(env);
    expect(later.of("/work/mu")).toEqual([
      {
        command: "jj log -r main --limit 4",
        ts: expect.any(Number),
      },
    ]);
  });

  test("a file another window wrote is taken back", async () => {
    const env = stateEnv();
    const store = new ShellHistory(env);
    store.record("/work/mu", "jj log");

    // The stamp has to move for the read to happen again, and two writes in the
    // same breath can share one.
    await new Promise((done) => setTimeout(done, 20));
    writeFileSync(
      storePath(env),
      JSON.stringify({
        folders: { "/work/mu": [{ command: "bun run dev", ts: Date.now() }] },
      }),
    );

    expect(linesOf(store, "/work/mu")).toEqual(["bun run dev"]);
  });

  test("a file that is not a store leaves the history empty", async () => {
    const env = stateEnv();
    const store = new ShellHistory(env);
    store.record("/work/mu", "jj log");

    await new Promise((done) => setTimeout(done, 20));
    writeFileSync(storePath(env), "not a store at all");

    expect(linesOf(store, "/work/mu")).toEqual([]);
  });

  test("a blank line is not kept, and the age of a line is its own", () => {
    const store = new ShellHistory(stateEnv());

    store.record("/work/mu", "   ");
    expect(store.of("/work/mu")).toEqual([]);

    store.record("/work/mu", "  bun test  ");
    const [only] = store.of("/work/mu");
    expect(only?.command).toBe("bun test");
    expect(only!.ts).toBeGreaterThan(0);
  });
});
