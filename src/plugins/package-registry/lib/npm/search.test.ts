import { fakeDisk } from "../../../../../test/disk";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { beforeEach, describe, expect, test } from "vitest";

import { clampSearchLimit, hitsOf, searchNpm, totalOf } from "./search";

import { DEFAULT_SEARCH_LIMIT, MAX_SEARCH_LIMIT } from "../../constants";
import type { BytesReply } from "../../../core/lib/net/bytes";

// Set before every test: the run pins the environment back between tests,
// and a module-scope override would land on another file's tests under a
// runner that collects every file before running any.
const cacheDir = fakeDisk.folder("mu-registry");
beforeEach(() => {
  process.env["XDG_CACHE_HOME"] = cacheDir;
});

const payload = (entries: unknown[]) =>
  JSON.stringify({ objects: entries, total: entries.length });

const entry = (name: string, extra: Record<string, unknown> = {}) => ({
  score: { final: 42.567 },
  package: {
    name,
    version: "1.0.0",
    description: `the ${name} package`,
    date: "2026-09-30T10:00:00.000Z",
    publisher: { username: "someone" },
    ...extra,
  },
});

describe("hitsOf", () => {
  test("the registry's entries become rows, in its order", () => {
    const hits = hitsOf({
      objects: [entry("zod"), entry("valibot")],
      total: 2,
    });

    expect(hits.map((hit) => hit.name)).toEqual(["zod", "valibot"]);
    expect(hits[0]?.version).toBe("1.0.0");
    expect(hits[0]?.publishedAt).toBe("2026-09-30T10:00:00.000Z");
    expect(hits[0]?.url).toBe("https://www.npmjs.com/package/zod");
    expect(hits[0]?.score).toBe(42.57);
    expect(totalOf({ objects: [], total: 998 })).toBe(998);
  });

  test("an entry that names no package is dropped, not drawn as a blank row", () => {
    const hits = hitsOf({
      objects: [
        entry("zod"),
        { score: { final: 1 }, package: { version: "1" } },
      ],
    });

    expect(hits).toHaveLength(1);
    expect(totalOf({ objects: [] })).toBe(-1);
  });
});

describe("clampSearchLimit", () => {
  test("a call that asks for nothing gets the default", () => {
    expect(clampSearchLimit(undefined)).toBe(DEFAULT_SEARCH_LIMIT);
  });

  test("the cap is a cap in both directions", () => {
    expect(clampSearchLimit(0)).toBe(1);
    expect(clampSearchLimit(MAX_SEARCH_LIMIT + 50)).toBe(MAX_SEARCH_LIMIT);
  });
});

describe("searchNpm", () => {
  const counting = (body: string) => {
    let calls = 0;
    return {
      calls: () => calls,
      load: async (): Promise<BytesReply> => {
        calls += 1;
        return { code: 200, body, error: "" };
      },
    };
  };

  test("a query is paid for once and kept for the rest of the day", async () => {
    const registry = counting(payload([entry("tiny-ipc")]));

    const first = await searchNpm({ query: "tiny ipc", load: registry.load });
    const second = await searchNpm({ query: "tiny ipc", load: registry.load });

    expect(registry.calls()).toBe(1);
    expect(first.cached).toBe(false);
    expect(second.cached).toBe(true);
    expect(second.hits.map((hit) => hit.name)).toEqual(["tiny-ipc"]);
  });

  test("a query that matches nothing is `no-results`, not a failure", async () => {
    const registry = counting(payload([]));
    const figure = await searchNpm({
      query: "nothing-matches-this",
      load: registry.load,
    });

    expect(figure.status).toBe("no-results");
    expect(figure.hits).toHaveLength(0);
    expect(figure.error).toBe("");
  });

  test("the registry answering 500 says so, and the figure is not a miss", async () => {
    const figure = await searchNpm({
      query: "zod",
      load: async () => ({
        code: 500,
        body: "registry unavailable",
        error: "HTTP 500",
      }),
    });

    expect(figure.status).toBe("failed");
    expect(figure.error).toContain("HTTP 500");
    expect(figure.error).toContain("registry unavailable");
  });

  test("an empty query never reaches the network", async () => {
    let calls = 0;
    const figure = await searchNpm({
      query: "   ",
      load: async () => {
        calls += 1;
        return { code: 200, body: "{}", error: "" };
      },
    });

    expect(calls).toBe(0);
    expect(figure.status).toBe("failed");
    expect(figure.error).toBe("missing required parameter: query");
  });
});
