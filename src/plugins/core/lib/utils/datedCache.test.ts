import { fakeDisk } from "../../../../../test/disk";
import { mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { beforeEach, describe, expect, test } from "vitest";

import { readCache, writeCache } from "./datedCache";

// Set before every test: the run pins the environment back between tests,
// and a module-scope override would land on another file's tests under a
// runner that collects every file before running any.
const scratch = fakeDisk.folder("mu-cache");
beforeEach(() => {
  process.env["XDG_CACHE_HOME"] = scratch;
});

const DAY_MS = 24 * 60 * 60 * 1000;

describe("readCache / writeCache", () => {
  test("a read written now is read back with its age", async () => {
    await writeCache("probe", "https://example.com/a", { text: "hello" });
    const hit = await readCache<{ text: string }>(
      "probe",
      "https://example.com/a",
      DAY_MS,
    );

    expect(hit?.value.text).toBe("hello");
    expect(typeof hit?.at).toBe("number");
  });

  test("the same scope in another namespace is another entry", async () => {
    await writeCache("other", "https://example.com/a", { text: "elsewhere" });
    const hit = await readCache<{ text: string }>(
      "probe",
      "https://example.com/a",
      DAY_MS,
    );

    expect(hit?.value.text).toBe("hello");
  });

  test("an entry older than its ttl is a miss", async () => {
    const dir = join(scratch, "mu", "stale");
    mkdirSync(dir, { recursive: true });
    const { createHash } = await import("node:crypto");
    const key = createHash("sha256").update("scope").digest("hex");
    const anAgeAgo = Date.now() - DAY_MS - 3_600_000;
    writeFileSync(
      join(dir, `${key}.json`),
      JSON.stringify({ at: anAgeAgo, value: { text: "yesterday" } }),
      "utf8",
    );

    expect(
      await readCache<{ text: string }>("stale", "scope", DAY_MS),
    ).toBeNull();
  });

  test("a scope nobody wrote is a miss", async () => {
    expect(
      await readCache("probe", "https://example.com/never", DAY_MS),
    ).toBeNull();
  });

  test("a file that is not a cache entry is a miss, not a crash", async () => {
    const dir = join(scratch, "mu", "broken");
    mkdirSync(dir, { recursive: true });

    const { createHash } = await import("node:crypto");
    const key = createHash("sha256").update("scope").digest("hex");
    writeFileSync(join(dir, `${key}.json`), "{ not json", "utf8");

    expect(await readCache("broken", "scope", DAY_MS)).toBeNull();
  });
});
