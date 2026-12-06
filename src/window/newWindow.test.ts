import { describe, expect, test } from "vitest";
import {
  spawnWindowIn,
  type SpawnedWindow,
  type WindowSpawner,
} from "./newWindow";

interface FakeChild extends SpawnedWindow {
  unrefed: boolean;
  fire: (event: string, ...args: unknown[]) => void;
}

function fakeChild(): FakeChild {
  const handlers = new Map<string, (...args: never[]) => void>();
  const made: FakeChild = {
    unrefed: false,
    unref: () => {
      made.unrefed = true;
    },
    once: (event: string, handler: (...args: never[]) => void): void => {
      handlers.set(event, handler);
    },
    fire: (event: string, ...args: unknown[]): void => {
      const handler = handlers.get(event) as
        | ((...args: unknown[]) => void)
        | undefined;
      handler?.(...args);
    },
  };
  return made;
}

function spawnerOver(child: FakeChild): WindowSpawner {
  return () => child;
}

describe("a window started in another folder", () => {
  test("a window that reports its spawn settles at once", async () => {
    const child = fakeChild();
    const started = spawnWindowIn("/tmp/room", spawnerOver(child));
    child.fire("spawn");
    await expect(started).resolves.toEqual({ ok: true, cwd: "/tmp/room" });
    expect(child.unrefed).toBe(true);
  });

  test("a window that fails to start says why", async () => {
    const child = fakeChild();
    const started = spawnWindowIn("/tmp/room", spawnerOver(child));
    child.fire("error", new Error("no such road"));
    await expect(started).resolves.toEqual({
      ok: false,
      error: "no such road",
    });
  });

  test("a window that reports nothing still settles, and the wait is capped", async () => {
    const child = fakeChild();
    const started = spawnWindowIn("/tmp/room", spawnerOver(child));
    // Nothing is fired: the cap answers on its own, so the panel never
    // waits on an event that may not come.
    await expect(started).resolves.toEqual({ ok: true, cwd: "/tmp/room" });
  });

  test("a window that dies at once says so through its exit", async () => {
    const child = fakeChild();
    const started = spawnWindowIn("/tmp/room", spawnerOver(child));
    child.fire("close", 1);
    await expect(started).resolves.toEqual({
      ok: false,
      error: "the new window refused it (exit 1)",
    });
  });

  test("a window that cannot be started at all answers the reason", async () => {
    const refusing: WindowSpawner = () => {
      throw new Error("the command is not there");
    };
    await expect(spawnWindowIn("/tmp/room", refusing)).resolves.toEqual({
      ok: false,
      error: "the command is not there",
    });
  });
});