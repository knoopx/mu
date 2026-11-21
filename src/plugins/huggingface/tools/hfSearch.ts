import { Type } from "typebox";

import type { PluginTool } from "../../core/lib/plugin/manifest";
import { toolResult } from "../../core/lib/agent/toolText";
import { limitParam } from "../../core/lib/agent/searchParams";
import { DEFAULT_SEARCH_LIMIT, MAX_SEARCH_LIMIT } from "../constants";
import { searchAnswerOf } from "../lib/answer";
import { searchModels } from "../lib/search";
import { isModelSort, tagOf } from "../lib/urls";
import type { SearchFigure } from "../types";
import { AI_TOOLSET } from "../constants";

const Parameters = Type.Object({
  query: Type.String({
    minLength: 1,
    pattern: "^\\s*\\S",
    description:
      "What to look for — keywords, not a sentence. A repo id fragment (`Qwen2.5-Coder GGUF`) finds the family.",
  }),
  limit: limitParam("models", DEFAULT_SEARCH_LIMIT, MAX_SEARCH_LIMIT),
  sort: Type.Optional(
    Type.Union(
      [
        Type.Literal("downloads"),
        Type.Literal("likes"),
        Type.Literal("trending"),
        Type.Literal("created"),
        Type.Literal("modified"),
      ],
      {
        description:
          "What to rank by: `downloads` (the default), `likes`, `trending`, `created`, `modified`.",
      },
    ),
  ),
  tag: Type.Optional(
    Type.String({
      maxLength: 60,
      description:
        "One hub tag to filter by — `gguf`, `safetensors`, `text-generation`, `text-classification`.",
    }),
  ),
});

export const hfSearchTool: PluginTool<typeof Parameters, SearchFigure> = {
  name: "hf-search",
  toolsets: [AI_TOOLSET],
  icon: "search",
  label: "HF Search",
  description:
    "Searches Hugging Face for models and returns the hub's own ranked list: repo id, " +
    "downloads, likes, task, weight format and upload date. Use it to find the repo of " +
    "a model family — including its GGUF and quantised variants — before a local " +
    "runtime is set up. Read one repo with `hf-fetch` when the list is not enough.",
  promptSnippet: "Search Hugging Face for models and get the ranked list",
  promptGuidelines: [
    "Use hf-search before hf-fetch when the exact repo id is not known; the hub's search is keyword-shaped, so keep it to a family name and a format.",
    "The rank is the hub's sort, not a review: downloads say what is popular, and popularity does not say a model fits the machine in front of you.",
    "A name found here is handed to hf-fetch as `model`, with its owner still attached.",
  ],

  executionMode: "parallel",
  parameters: Parameters,

  async execute(_toolCallId, params, signal) {
    const figure = await searchModels({
      query: params.query,
      ...(params.limit === undefined ? {} : { limit: params.limit }),
      ...(isModelSort(params.sort) ? { sort: params.sort } : {}),
      ...(params.tag === undefined ? {} : { tag: tagOf(params.tag) }),
      signal,
    });

    return toolResult(searchAnswerOf(figure), figure);
  },
};
