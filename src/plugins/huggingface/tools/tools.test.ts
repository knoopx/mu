// Both Hugging Face tools read the hub over HTTP through one loader door. Each
// test stands at that door — the hub's JSON body, or a stubbed loader — and lets
// the reading, ranking and shaping above it run for real. Every subject is its
// own, because a record is kept for six hours and a kept record would answer the
// next test instead of the load the test asked for.
import { beforeEach, describe, expect, test } from "vitest";
import {
  DEFAULT_SEARCH_LIMIT,
  HF_FETCH_TOOL,
  HF_SEARCH_TOOL,
  MAX_REPO_CHARS,
  MODEL_TOOLS,
} from "../constants";
import type { BytesLoader } from "../../core/lib/net/bytes";
import { detailAnswerOf, searchAnswerOf } from "../lib/answer";
import { detailOf, readModel, variantLabelOf } from "../lib/detail";
import { hitsOf, searchModels } from "../lib/search";
import {
  hfModelUrl,
  hfSearchUrl,
  isModelSort,
  modelPageUrl,
  repoRefOf,
  tagOf,
} from "../lib/urls";
import { hfFetchCommand } from "./hfFetch";
import { hfSearchCommand } from "./hfSearch";

async function call(
  command: unknown,
  params: Record<string, unknown>,
): Promise<{ text: string; details: Record<string, unknown> }> {
  const result = (await (
    command as { execute: (...args: unknown[]) => Promise<unknown> }
  ).execute("call", params, undefined)) as {
    content: { type: string; text?: string }[];
    details: unknown;
  };
  return {
    text: result.content
      .map((part) => (part.type === "text" ? (part.text ?? "") : ""))
      .join("\n"),
    details: result.details as Record<string, unknown>,
  };
}

// The hub's answer, swapped per test. The command's execute reads it through the
// real fetch, which the test setup would otherwise let throw at the network.
const fetched: string[] = [];
let hub = { body: "", code: 200 };
beforeEach(() => {
  fetched.length = 0;
  hub = { body: "", code: 200 };
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    fetched.push(String(input));
    return new Response(hub.body, { status: hub.code });
  }) as typeof fetch;
});

// The loader seam the lib functions take: hand them a body and a status, and
// record the url they asked for so the test can see what was requested.
const stubLoader = (body: string, code = 200, seen?: string[]): BytesLoader =>
  async (url) => {
    seen?.push(url);
    return { code, body, error: "" };
  };

const detailPayload = (over: Record<string, unknown> = {}): Record<
  string,
  unknown
> => ({
  id: "Hub/Detail-Model",
  pipeline_tag: "text-generation",
  library_name: "transformers",
  tags: ["transformers", "gguf", "license:mit", "arxiv:2401.00001"],
  downloads: 1000,
  likes: 10,
  cardData: { license: "mit", language: ["en", "fr"] },
  gguf: {
    total: 7_000_000_000,
    architecture: "Llama",
    context_length: 4096,
    totalFileSize: 4_000_000_000,
  },
  safetensors: { total: 7_000_000_000 },
  siblings: [
    { rfilename: "model-Q4_K_M.gguf", size: 3_000_000_000 },
    { rfilename: "model-Q8_0.gguf", size: 6_000_000_000 },
    { rfilename: "config.json", size: 500 },
  ],
  usedStorage: 9_000_000_500,
  ...over,
});

describe("the model tools' shape", () => {
  test("each names itself the way the registry and the constants know it", () => {
    expect(MODEL_TOOLS).toEqual([HF_SEARCH_TOOL, HF_FETCH_TOOL]);
    expect(hfSearchCommand.name).toBe(HF_SEARCH_TOOL);
    expect(hfFetchCommand.name).toBe(HF_FETCH_TOOL);
  });

  test("each carries an icon, a label and words that are not empty", () => {
    expect(hfSearchCommand.icon).toBe("search");
    expect(hfSearchCommand.label).toBe("HF Search");
    expect(hfFetchCommand.icon).toBe("download");
    expect(hfFetchCommand.label).toBe("HF Model");
    for (const command of [hfSearchCommand, hfFetchCommand]) {
      expect(command.description.length).toBeGreaterThan(0);
      expect(command.promptSnippet?.length ?? 0).toBeGreaterThan(0);
      expect(command.executionMode).toBe("parallel");
    }
  });

  test("each carries guidelines a model can follow", () => {
    for (const command of [hfSearchCommand, hfFetchCommand]) {
      expect(Array.isArray(command.promptGuidelines)).toBe(true);
      expect(command.promptGuidelines?.length ?? 0).toBeGreaterThan(0);
      for (const guideline of command.promptGuidelines ?? []) {
        expect(typeof guideline).toBe("string");
        expect(guideline.length).toBeGreaterThan(0);
      }
    }
  });

  test("search wants a query and allows a limit, a sort and a tag", () => {
    const schema = hfSearchCommand.parameters as unknown as {
      properties: Record<string, Record<string, unknown>>;
      required: string[];
    };
    expect(schema.required).toContain("query");
    expect(schema.properties.query?.type).toBe("string");
    expect(schema.properties.query?.minLength).toBe(1);
    expect(schema.properties.limit).toBeDefined();
    expect(schema.properties.sort).toBeDefined();
    expect(schema.properties.tag).toBeDefined();
  });

  test("fetch wants a model id and nothing else", () => {
    const schema = hfFetchCommand.parameters as unknown as {
      properties: Record<string, Record<string, unknown>>;
      required: string[];
    };
    expect(schema.required).toEqual(["model"]);
    expect(schema.properties.model?.type).toBe("string");
    expect(schema.properties.model?.maxLength).toBe(MAX_REPO_CHARS);
  });
});

describe("repoRefOf", () => {
  test("it takes a bare owner/name apart cleanly", () => {
    expect(repoRefOf("Qwen/Qwen2.5-Coder")).toEqual({
      name: "Qwen/Qwen2.5-Coder",
      error: "",
    });
  });

  test("it trims the space around an id", () => {
    expect(repoRefOf("  Qwen/Qwen2.5  ")).toEqual({
      name: "Qwen/Qwen2.5",
      error: "",
    });
  });

  test("it takes a hub url apart down to the repo", () => {
    expect(repoRefOf("https://huggingface.co/Qwen/Qwen2.5")).toEqual({
      name: "Qwen/Qwen2.5",
      error: "",
    });
  });

  test("it drops the blob path a file url carries", () => {
    expect(
      repoRefOf("https://huggingface.co/Qwen/Qwen2.5/blob/main/model.gguf"),
    ).toEqual({ name: "Qwen/Qwen2.5", error: "" });
  });

  test("it refuses a page on another host", () => {
    const ref = repoRefOf("https://example.com/Qwen/Qwen2.5");
    expect(ref.error).toContain("another host");
  });

  test("it refuses an id with nothing in it", () => {
    expect(repoRefOf("   ")).toEqual({
      name: "",
      error: "missing required parameter: model",
    });
  });

  test("it refuses an id with a space in it", () => {
    expect(repoRefOf("has a space").error).toContain("has a space in it");
  });

  test("it refuses an id that walks a path", () => {
    expect(repoRefOf("a/../b").error).toContain("walks a path");
  });

  test("it refuses an id with more than one slash", () => {
    expect(repoRefOf("a/b/c").error).toContain("more than one slash");
  });

  test("it refuses an id that is only slashes", () => {
    expect(repoRefOf("/")).toEqual({
      name: "",
      error: "that is not a model id",
    });
  });

  test("it refuses an id past the length one may be", () => {
    const ref = repoRefOf("x".repeat(MAX_REPO_CHARS + 1));
    expect(ref.error).toContain(`past the ${String(MAX_REPO_CHARS)}`);
  });
});

describe("the hub urls and tags", () => {
  test("it builds the search url from the query, limit, sort and tag", () => {
    const url = hfSearchUrl("qwen", 10, "downloads", "");
    expect(url).toContain("search=qwen");
    expect(url).toContain("limit=10");
    expect(url).toContain("sort=downloads");
    expect(url).toContain("direction=-1");
    expect(url).toContain("full=true");
    expect(url).not.toContain("filter=");

    const tagged = hfSearchUrl("qwen", 5, "likes", "gguf");
    expect(tagged).toContain("sort=likes");
    expect(tagged).toContain("filter=gguf");
  });

  test("it builds the model and page urls from a repo id", () => {
    expect(hfModelUrl("a/b")).toBe(
      "https://huggingface.co/api/models/a/b?blobs=true",
    );
    expect(modelPageUrl("a/b")).toBe("https://huggingface.co/a/b");
  });

  test("it lowers, trims and cuts a tag to the length one may be", () => {
    expect(tagOf("  GGUF  ")).toBe("gguf");
    expect(tagOf(undefined)).toBe("");
    expect(tagOf("x".repeat(70))).toHaveLength(60);
  });

  test("it knows which sorts the hub ranks by", () => {
    for (const sort of ["downloads", "likes", "trending", "created", "modified"]) {
      expect(isModelSort(sort)).toBe(true);
    }
    expect(isModelSort("bogus")).toBe(false);
    expect(isModelSort(5)).toBe(false);
  });
});

describe("hitsOf", () => {
  test("it keeps the hits the hub named and drops the ones it did not", () => {
    const hits = hitsOf([
      {
        modelId: "a/b",
        downloads: 5,
        likes: 2,
        pipeline_tag: "text-generation",
        library_name: "transformers",
        tags: ["gguf", "license:mit"],
        gated: false,
      },
      { id: "c" },
      {},
    ]);
    expect(hits).toHaveLength(2);
    expect(hits[0]).toMatchObject({
      name: "a/b",
      author: "a",
      downloads: 5,
      likes: 2,
      pipeline: "text-generation",
      library: "transformers",
      tags: ["gguf"],
      gated: false,
    });
    expect(hits[1].name).toBe("c");
  });

  test("it reads a gated repo from a string as well as a boolean", () => {
    const hits = hitsOf([{ modelId: "a/b", gated: "manual" }]);
    expect(hits[0].gated).toBe(true);
  });

  test("it counts a download figure that is not a number as none", () => {
    const hits = hitsOf([{ modelId: "a/b", downloads: "many" }]);
    expect(hits[0].downloads).toBe(0);
  });
});

describe("detailOf and variantLabelOf", () => {
  test("it reads a model record into the figure the answer is built from", () => {
    const detail = detailOf(detailPayload());
    expect(detail.name).toBe("Hub/Detail-Model");
    expect(detail.author).toBe("Hub");
    expect(detail.pipeline).toBe("text-generation");
    expect(detail.library).toBe("transformers");
    expect(detail.license).toBe("mit");
    expect(detail.gated).toBe("");
    expect(detail.private).toBe(false);
    expect(detail.downloads).toBe(1000);
    expect(detail.parameters).toBe(7_000_000_000);
    expect(detail.architecture).toBe("Llama");
    expect(detail.contextLength).toBe(4096);
    expect(detail.languages).toEqual(["en", "fr"]);
    expect(detail.papers).toEqual(["2401.00001"]);
    expect(detail.tags).toEqual(["transformers", "gguf"]);
  });

  test("it ranks the quantisations biggest first and sums their bytes", () => {
    const detail = detailOf(detailPayload());
    expect(detail.variants.map((variant) => variant.label)).toEqual([
      "Q8_0",
      "Q4_K_M",
    ]);
    expect(detail.weightBytes).toBe(3_000_000_000);
    expect(detail.largestVariantBytes).toBe(6_000_000_000);
    expect(detail.weightCount).toBe(2);
    expect(detail.fileCount).toBe(3);
  });

  test("it reads a gated repo's gate from the record", () => {
    expect(detailOf(detailPayload({ gated: true })).gated).toBe("manual");
    expect(detailOf(detailPayload({ gated: "embargo" })).gated).toBe("embargo");
    expect(detailOf(detailPayload({ private: true })).private).toBe(true);
  });

  test("it names a quantisation from a weight file's stem", () => {
    expect(variantLabelOf("model-Q4_K_M.gguf")).toBe("Q4_K_M");
    expect(variantLabelOf("model-Q8_0.gguf")).toBe("Q8_0");
    expect(variantLabelOf("model-f16.safetensors")).toBe("F16");
  });

  test("it finds no quantisation in a shard name or a plain file", () => {
    expect(variantLabelOf("model-00001-of-00002.gguf")).toBe("");
    expect(variantLabelOf("README.md")).toBe("");
  });
});

describe("searchModels", () => {
  test("it asks the hub for the limit it was given, and a default when none was", async () => {
    const given: string[] = [];
    await searchModels({
      query: "limit-given",
      limit: 3,
      load: stubLoader("[]", 200, given),
    });
    const plain: string[] = [];
    await searchModels({ query: "limit-plain", load: stubLoader("[]", 200, plain) });
    expect(given[0]).toContain("limit=3");
    expect(plain[0]).toContain(`limit=${String(DEFAULT_SEARCH_LIMIT)}`);
  });

  test("it maps the sort it was given onto the hub's own field", async () => {
    const likes: string[] = [];
    await searchModels({
      query: "sort-likes",
      sort: "likes",
      load: stubLoader("[]", 200, likes),
    });
    expect(likes[0]).toContain("sort=likes");
    const created: string[] = [];
    await searchModels({
      query: "sort-created",
      sort: "created",
      load: stubLoader("[]", 200, created),
    });
    expect(created[0]).toContain("sort=createdAt");
  });

  test("it passes a tag through as the hub's filter", async () => {
    const seen: string[] = [];
    await searchModels({
      query: "tag-filter",
      tag: "gguf",
      load: stubLoader("[]", 200, seen),
    });
    expect(seen[0]).toContain("filter=gguf");
  });

  test("it answers with the hits the hub ranked", async () => {
    const figure = await searchModels({
      query: "ranked-hits",
      load: stubLoader(
        JSON.stringify([
          { modelId: "a/one", downloads: 10 },
          { modelId: "a/two", downloads: 5 },
        ]),
      ),
    });
    expect(figure.status).toBe("ok");
    expect(figure.hits.map((hit) => hit.name)).toEqual(["a/one", "a/two"]);
  });

  test("it says so when the hub found nothing", async () => {
    const figure = await searchModels({
      query: "hub-empty",
      load: stubLoader("[]"),
    });
    expect(figure.status).toBe("no-results");
    expect(figure.hits).toEqual([]);
  });

  test("it reads a missing repo as no results", async () => {
    const figure = await searchModels({
      query: "hub-404",
      load: stubLoader("", 404),
    });
    expect(figure.status).toBe("no-results");
  });

  test("it says the hub failed when the hub says so", async () => {
    const figure = await searchModels({
      query: "hub-500",
      load: stubLoader("boom", 500),
    });
    expect(figure.status).toBe("failed");
    expect(figure.error).toContain("500");
  });

  test("it refuses a query with nothing in it without asking the hub", async () => {
    const seen: string[] = [];
    const figure = await searchModels({
      query: "   ",
      load: stubLoader("[]", 200, seen),
    });
    expect(figure.status).toBe("failed");
    expect(figure.error).toContain("missing required parameter: query");
    expect(seen).toHaveLength(0);
  });

  test("its answer says nothing matched when the hub found nothing", () => {
    const text = searchAnswerOf({
      status: "no-results",
      query: "nothing",
      sort: "downloads",
      tag: "",
      hits: [],
      notShown: 0,
      error: "",
      elapsedMs: 0,
      cached: false,
    });
    expect(text).toContain("no model matched");
  });
});

describe("readModel", () => {
  test("it reads the record the hub names", async () => {
    const figure = await readModel({
      repo: "Hub/Detail-Model",
      load: stubLoader(JSON.stringify(detailPayload())),
    });
    expect(figure.status).toBe("ok");
    expect(figure.detail?.name).toBe("Hub/Detail-Model");
    expect(figure.detail?.license).toBe("mit");
  });

  test("it reads a repo the hub does not have as not-found", async () => {
    const figure = await readModel({
      repo: "Hub/Gone",
      load: stubLoader("", 404),
    });
    expect(figure.status).toBe("not-found");
    expect(figure.detail).toBeNull();
    expect(figure.error).toContain("Hub/Gone");
  });

  test("it says the hub failed when the hub says so", async () => {
    const figure = await readModel({
      repo: "Hub/Broken",
      load: stubLoader("boom", 500),
    });
    expect(figure.status).toBe("failed");
  });

  test("it refuses a record with no model id in it", async () => {
    const figure = await readModel({
      repo: "Hub/Empty",
      load: stubLoader("{}"),
    });
    expect(figure.status).toBe("failed");
    expect(figure.error).toContain("no model id");
  });

  test("its answer says what the repo is gated and where to accept it", () => {
    const detail = detailOf(detailPayload({ gated: "manual" }));
    const text = detailAnswerOf({
      status: "ok",
      name: detail.name,
      detail,
      error: "",
      elapsedMs: 0,
      cached: false,
    });
    expect(text).toContain("gated (manual)");
    expect(text).toContain(detail.url);
  });
});

describe("the commands end to end", () => {
  test("hf-fetch reads a model the hub names", async () => {
    hub = {
      body: JSON.stringify(
        detailPayload({ id: "Hub/Fetch-Model", modelId: "Hub/Fetch-Model" }),
      ),
      code: 200,
    };
    const answer = await call(hfFetchCommand, { model: "Hub/Fetch-Model" });
    expect(answer.details.status).toBe("ok");
    const detail = answer.details.detail as {
      name: string;
      parameters: number;
    };
    expect(detail.name).toBe("Hub/Fetch-Model");
    expect(detail.parameters).toBe(7_000_000_000);
  });

  test("hf-fetch refuses a model id that is not one, without asking the hub", async () => {
    const answer = await call(hfFetchCommand, { model: "a//b" });
    expect(answer.details.status).toBe("failed");
    expect(fetched).toHaveLength(0);
  });

  test("hf-search ranks what the hub found", async () => {
    hub = {
      body: JSON.stringify([
        {
          modelId: "Hub/Search-Model",
          downloads: 42,
          likes: 3,
          pipeline_tag: "text-generation",
        },
      ]),
      code: 200,
    };
    const answer = await call(hfSearchCommand, { query: "hub search model" });
    expect(answer.details.status).toBe("ok");
    const hits = answer.details.hits as { name: string; downloads: number }[];
    expect(hits[0].name).toBe("Hub/Search-Model");
    expect(hits[0].downloads).toBe(42);
  });

  test("hf-search refuses a query with nothing in it", async () => {
    const answer = await call(hfSearchCommand, { query: "   " });
    expect(answer.details.status).toBe("failed");
    expect(fetched).toHaveLength(0);
  });
});