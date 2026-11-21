import { Type } from "typebox";

import type { PluginTool } from "../../core/lib/plugin/manifest";
import { toolResult } from "../../core/lib/agent/toolText";
import { MAX_REPO_CHARS } from "../constants";
import { detailAnswerOf } from "../lib/answer";
import { readModel } from "../lib/detail";
import { repoRefOf } from "../lib/urls";
import type { DetailFigure } from "../types";
import { AI_TOOLSET } from "../constants";

const Parameters = Type.Object({
  model: Type.String({
    minLength: 1,
    maxLength: MAX_REPO_CHARS,
    description:
      "The repo id, exactly as the hub spells it — `Qwen/Qwen2.5-Coder-7B-Instruct-GGUF`. A pasted hub URL is taken apart for you.",
  }),
});

export const hfFetchTool: PluginTool<typeof Parameters, DetailFigure> = {
  name: "hf-fetch",
  toolsets: [AI_TOOLSET],
  icon: "download",
  label: "HF Model",
  description:
    "Reads one Hugging Face model repo: task, licence, parameter count, the bytes the " +
    "weights cost, every quantisation it offers with its size, the files in the repo, " +
    "context length, base model, datasets and papers, and whether the repo is gated. " +
    "Use it before downloading anything, so the download is the right file.",
  promptSnippet:
    "Read one Hugging Face model's record — licence, size, quantisations, gating",
  promptGuidelines: [
    "Use hf-fetch before fetching weights: its record answers the licence, the bytes, and which quantisation is which size.",
    "A gated or private repo fails at download time, not at read time: the record says which, so the terms can be accepted first.",
    "Parameter counts and byte counts are different figures — a 7B model is not 7 GB, and the answer keeps both apart.",
  ],

  executionMode: "parallel",
  parameters: Parameters,

  async execute(_toolCallId, params, signal) {
    const ref = repoRefOf(params.model);

    if (ref.error !== "") {
      const figure: DetailFigure = {
        status: "failed",
        name: params.model.trim(),
        detail: null,
        error: `${ref.error} — a model id is \`owner/name\`, or a bare name for the few repos at the hub's root`,
        elapsedMs: 0,
        cached: false,
      };
      return toolResult(detailAnswerOf(figure), figure);
    }

    const figure = await readModel({
      repo: ref.name,
      signal,
    });

    return toolResult(detailAnswerOf(figure), figure);
  },
};
