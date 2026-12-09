import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { beforeEach, describe, expect, test } from "vitest";

import { detailOf, readModel, variantLabelOf } from "./detail";
import type { BytesReply } from "../../core/lib/net/bytes";

// Set before every test: the run pins the environment back between tests,
// and a module-scope override would land on another file's tests under a
// runner that collects every file before running any.
const cacheDir = mkdtempSync(join(tmpdir(), "mu-huggingface-detail-"));
beforeEach(() => {
  process.env["XDG_CACHE_HOME"] = cacheDir;
});

const GG = 1024 * 1024 * 1024;

const ggufPayload = {
  modelId: "Qwen/Mistral-7B-Instruct-v0.2-GGUF",
  author: "Qwen",
  pipeline_tag: "text-generation",
  library_name: "transformers",
  downloads: 376541,
  likes: 657,
  gated: false,
  private: false,
  createdAt: "2024-09-18T11:40:39.000Z",
  lastModified: "2024-11-12T09:00:00.000Z",
  usedStorage: 15 * GG,
  gguf: {
    total: 7615616512,
    architecture: "qwen2",
    context_length: 131072,
    totalFileSize: 14 * GG,
  },
  tags: [
    "gguf",
    "chat",
    "endpoints_compatible",
    "region:us",
    "license:apache-2.0",
    "arxiv:2409.12186",
    "base_model:mistralai/Mistral-7B-Instruct-v0.2",
    "base_model:quantized:mistralai/Mistral-7B-Instruct-v0.2",
  ],
  cardData: {
    license: "apache-2.0",
    language: ["en"],
    base_model: ["mistralai/Mistral-7B-Instruct-v0.2"],
  },
  siblings: [
    { rfilename: "README.md" },
    { rfilename: ".gitattributes" },
    { rfilename: "mistral-7b-instruct-v0.2.Q4_K_M.gguf", size: 4 * GG },
    { rfilename: "mistral-7b-instruct-v0.2.Q8_0.gguf", size: 8 * GG },
    {
      rfilename: "mistral-7b-instruct-v0.2-fp16-00001-of-00004.gguf",
      size: 4 * GG,
    },
    {
      rfilename: "mistral-7b-instruct-v0.2-fp16-00002-of-00004.gguf",
      size: 4 * GG,
    },
    {
      rfilename: "mistral-7b-instruct-v0.2-fp16-00003-of-00004.gguf",
      size: 4 * GG,
    },
    {
      rfilename: "mistral-7b-instruct-v0.2-fp16-00004-of-00004.gguf",
      size: 4 * GG,
    },
  ],
};

const safetensorsPayload = {
  modelId: "mistralai/Mistral-7B-Instruct-v0.2",
  author: "mistralai",
  safetensors: { parameters: { BF16: 7615616512 }, total: 7615616512 },
  usedStorage: 15 * GG,
  config: { architectures: ["MistralForCausalLM"], model_type: "mistral" },
  siblings: [
    { rfilename: "model-00001-of-00004.safetensors", size: 5 * GG },
    { rfilename: "model-00002-of-00004.safetensors", size: 5 * GG },
    { rfilename: "config.json" },
  ],
  tags: ["transformers", "safetensors"],
};

describe("variantLabelOf", () => {
  test("both naming styles put the quant at the end", () => {
    expect(variantLabelOf("mistral-7b-instruct-v0.2.Q4_K_M.gguf")).toBe(
      "Q4_K_M",
    );
    expect(variantLabelOf("mistral-7b-instruct-v0.2.Q8_0.gguf")).toBe("Q8_0");
    expect(variantLabelOf("model-fp16-00001-of-00004.gguf")).toBe("FP16");
    expect(variantLabelOf("model-IQ4_XS.gguf")).toBe("IQ4_XS");
  });

  test("a file that is not named by a quant keeps its own row instead of inventing one", () => {
    expect(variantLabelOf("model-00001-of-00004.safetensors")).toBe("");
    expect(variantLabelOf("mmproj-model-f16.gguf")).toBe("F16");
    expect(variantLabelOf("README.md")).toBe("");
  });
});

describe("detailOf", () => {
  test("shards fold into quantisations, biggest first, with the bytes each costs", () => {
    const detail = detailOf(ggufPayload);

    expect(detail.variants.map((variant) => variant.label)).toEqual([
      "FP16",
      "Q8_0",
      "Q4_K_M",
    ]);
    expect(detail.variants[0]?.shards).toBe(4);
    expect(detail.variants[2]?.size).toBe(4 * GG);

    expect(detail.weightBytes).toBe(4 * GG);
    expect(detail.largestVariantBytes).toBe(16 * GG);
    expect(detail.weightCount).toBe(6);
    expect(detail.fileCount).toBe(8);
  });

  test("a parameter count is never read as a byte count", () => {
    const detail = detailOf(safetensorsPayload);
    expect(detail.parameters).toBe(7615616512);
    expect(detail.weightBytes).toBe(10 * GG);
    expect(detail.largestVariantBytes).toBe(0);
    expect(detail.architecture).toBe("mistral");
    expect(detail.variants).toEqual([]);
  });

  test("the hub's filing tags and doubled base models do not reach the record", () => {
    const detail = detailOf(ggufPayload);
    expect(detail.tags).toEqual(["gguf", "chat"]);
    expect(detail.license).toBe("apache-2.0");
    expect(detail.papers).toEqual(["2409.12186"]);
    expect(detail.baseModels).toEqual(["mistralai/Mistral-7B-Instruct-v0.2"]);
    expect(detail.contextLength).toBe(131072);
    expect(detail.updatedAt).toBe("2024-11-12");
  });
});

describe("readModel", () => {
  test("a repo the hub will not show an anonymous read is a refusal, not an empty record", async () => {
    const figure = await readModel({
      repo: "someorg/private-model",
      load: async (): Promise<BytesReply> => ({
        code: 401,
        body: JSON.stringify({ error: "Invalid username or password." }),
        error: "HTTP 401",
      }),
    });

    expect(figure.status).toBe("not-found");
    expect(figure.error).toContain("anonymous read");
    expect(figure.detail).toBeNull();
  });

  test("a repo that is simply not there says how to find one", async () => {
    const figure = await readModel({
      repo: "no-such-org/no-such-model",
      load: async (): Promise<BytesReply> => ({
        code: 404,
        body: '{"error":"Not Found"}',
        error: "HTTP 404",
      }),
    });

    expect(figure.status).toBe("not-found");
    expect(figure.error).toContain("find the id with hf-search");
  });

  test("a record with no id in it is a failure, not a model with an empty name", async () => {
    const figure = await readModel({
      repo: "a/b",
      load: async (): Promise<BytesReply> => ({
        code: 200,
        body: JSON.stringify({ tags: [] }),
        error: "",
      }),
    });

    expect(figure.status).toBe("failed");
    expect(figure.error).toContain("no model id");
  });

  test("a file list without sizes is still a file list — the hub was asked without blobs", async () => {
    const figure = await readModel({
      repo: "c/d",
      load: async (): Promise<BytesReply> => ({
        code: 200,
        body: JSON.stringify({
          modelId: "c/d",
          siblings: [{ rfilename: "model.gguf" }],
        }),
        error: "",
      }),
    });

    expect(figure.status).toBe("ok");
    expect(figure.detail?.files[0]?.size).toBe(0);
    expect(figure.detail?.weightBytes).toBe(0);
  });
});
