import { fakeDisk } from "../../../../test/disk";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { beforeEach, describe, expect, test } from "vitest";

import { clampSearchLimit, hitsOf, searchModels } from "./search";

import { DEFAULT_SEARCH_LIMIT, MAX_SEARCH_LIMIT } from "../constants";
import type { BytesReply } from "../../core/lib/net/bytes";

// Set before every test: the run pins the environment back between tests,
// and a module-scope override would land on another file's tests under a
// runner that collects every file before running any.
const cacheDir = fakeDisk.folder("mu-huggingface");
beforeEach(() => {
  process.env["XDG_CACHE_HOME"] = cacheDir;
});

const entry = (id: string, extra: Record<string, unknown> = {}) => ({
  id,
  modelId: id,
  author: id.split("/")[0],
  downloads: 376541,
  likes: 657,
  tags: [
    "transformers",
    "gguf",
    "region:us",
    "arxiv:2409.12186",
    "license:apache-2.0",
    "endpoints_compatible",
  ],
  pipeline_tag: "text-generation",
  library_name: "transformers",
  createdAt: "2024-09-18T11:40:39.000Z",
  ...extra,
});

const loader =
  (body: unknown, code = 200) =>
  async (): Promise<BytesReply> => ({
    code,
    body: JSON.stringify(body),
    error: code === 200 ? "" : `HTTP ${String(code)}`,
  });

describe("hitsOf", () => {
  test("the hub's entries become rows, in its order", () => {
    const hits = hitsOf([
      entry("Qwen/Qwen2.5-Coder-7B-Instruct-GGUF"),
      entry("bartowski/Other-GGUF"),
    ]);

    expect(hits.map((hit) => hit.name)).toEqual([
      "Qwen/Qwen2.5-Coder-7B-Instruct-GGUF",
      "bartowski/Other-GGUF",
    ]);
    expect(hits[0]?.downloads).toBe(376541);
    expect(hits[0]?.pipeline).toBe("text-generation");
    expect(hits[0]?.url).toBe(
      "https://huggingface.co/Qwen/Qwen2.5-Coder-7B-Instruct-GGUF",
    );
  });

  test("the hub's filing tags are dropped, so a tag says something about the model", () => {
    const [hit] = hitsOf([entry("a/b")]);
    expect(hit?.tags).toEqual(["transformers", "gguf"]);
  });

  test("an entry with no id is not a row, and a payload that is not a list is not a crash", () => {
    expect(hitsOf([{ downloads: 3 }])).toEqual([]);
    expect(hitsOf(null)).toEqual([]);
    expect(hitsOf({ message: "the hub was having a moment" })).toEqual([]);
  });

  test("a gated repo is marked, however the hub typed the field", () => {
    const [auto, bool] = hitsOf([
      entry("a/auto", { gated: "auto" }),
      entry("b/on", { gated: true }),
    ]);
    expect(auto?.gated).toBe(true);
    expect(bool?.gated).toBe(true);
  });
});

describe("clampSearchLimit", () => {
  test("a limit is bounded by the tool's own budget", () => {
    expect(clampSearchLimit(undefined)).toBe(DEFAULT_SEARCH_LIMIT);
    expect(clampSearchLimit(0)).toBe(1);
    expect(clampSearchLimit(9999)).toBe(MAX_SEARCH_LIMIT);
    expect(clampSearchLimit(Number.NaN)).toBe(DEFAULT_SEARCH_LIMIT);
  });
});

describe("searchModels", () => {
  test("an empty query is refused before a request is made", async () => {
    let asked = 0;
    const figure = await searchModels({
      query: "   ",
      load: async (): Promise<BytesReply> => {
        asked += 1;
        return { code: 200, body: "[]", error: "" };
      },
    });

    expect(figure.status).toBe("failed");
    expect(figure.error).toContain("missing required parameter: query");
    expect(asked).toBe(0);
  });

  test("the query, the sort and the tag filter ride the URL, and the rows come back in order", async () => {
    let url = "";
    const figure = await searchModels({
      query: "qwen gguf",
      limit: 2,
      sort: "likes",
      tag: "GGUF",
      load: async (asked: string): Promise<BytesReply> => {
        url = asked;
        return {
          code: 200,
          body: JSON.stringify([entry("a/one"), entry("b/two")]),
          error: "",
        };
      },
    });

    expect(url).toContain("search=qwen+gguf");
    expect(url).toContain("sort=likes");
    expect(url).toContain("filter=gguf");
    expect(url).toContain("limit=2");
    expect(figure.status).toBe("ok");
    expect(figure.hits.map((hit) => hit.name)).toEqual(["a/one", "b/two"]);
    expect(figure.cached).toBe(false);
  });

  test("a second search of the same query is answered from the cache, not the hub", async () => {
    let asked = 0;
    const counting = async (): Promise<BytesReply> => {
      asked += 1;
      return { code: 200, body: JSON.stringify([entry("c/three")]), error: "" };
    };

    const first = await searchModels({
      query: "cache-me-please",
      load: counting,
    });
    const second = await searchModels({
      query: "cache-me-please",
      load: counting,
    });

    expect(first.status).toBe("ok");
    expect(second.cached).toBe(true);
    expect(asked).toBe(1);
  });

  test("a search that matched nothing says so, and is not a failure", async () => {
    const figure = await searchModels({
      query: "nothing-matches-this-xyzzy",
      load: loader([]),
    });
    expect(figure.status).toBe("no-results");
    expect(figure.error).toBe("");
  });

  test("a hub that answers garbage fails loudly rather than empty", async () => {
    const figure = await searchModels({
      query: "broken",
      load: async (): Promise<BytesReply> => ({
        code: 200,
        body: "<html>nginx</html>",
        error: "",
      }),
    });
    expect(figure.status).toBe("failed");
    expect(figure.error).toContain("not JSON");
  });
});
