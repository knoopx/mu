import { Type } from "typebox";
import type { IconName } from "adwaita-gpuix";
import { toolResult } from "../../../core/lib/agent/toolText";
import type { PluginTool } from "../../../core/lib/plugin/manifest";
import { MAX_NAME_CHARS, PACKAGE_REGISTRIES_TOOLSET } from "../../constants";
import { detailAnswerOf, nameHintOf } from "./answer";
import { packageRefOf } from "./urls";
import type { DetailFigure, RegistrySource } from "../../types";

// One registry record call, asked of the registry the plugin stands for: the
// name is checked the same way, a refused name answers in the same figure, and
// the record the reader brings back is the answer. Only the words differ.

export interface FetchWords {
  tool: string;

  icon: IconName;

  label: string;

  nameHint: string;

  versionHint: string;

  description: string;

  promptSnippet: string;

  promptGuidelines: readonly string[];
}

export interface FetchCall {
  name: string;

  version?: string;

  signal?: AbortSignal;
}

export const fetchToolOf = (
  source: RegistrySource,
  words: FetchWords,
  read: (call: FetchCall) => Promise<DetailFigure>,
): PluginTool => ({
  name: words.tool,
  toolsets: [PACKAGE_REGISTRIES_TOOLSET],
  icon: words.icon,
  label: words.label,
  description: words.description,
  promptSnippet: words.promptSnippet,
  promptGuidelines: [...words.promptGuidelines],

  executionMode: "parallel",
  parameters: Type.Object({
    package: Type.String({
      minLength: 1,
      maxLength: MAX_NAME_CHARS,
      description: words.nameHint,
    }),
    version: Type.Optional(Type.String({ description: words.versionHint })),
  }),

  async execute(
    _toolCallId: string,
    params: { package: string; version?: string },
    signal?: AbortSignal,
  ) {
    const asked = (params.version ?? "").trim();
    const ref = packageRefOf(source, params.package);

    if (ref.error !== "") {
      const figure: DetailFigure = {
        status: "failed",
        source,
        name: params.package.trim(),
        version: asked,
        detail: null,
        error: `${ref.error} — ${nameHintOf(source)}`,
        elapsedMs: 0,
        cached: false,
      };
      return toolResult(detailAnswerOf(figure), figure);
    }

    const figure = await read({
      name: ref.name,
      ...(asked === "" ? {} : { version: asked }),
      signal,
    });

    return toolResult(detailAnswerOf(figure), figure);
  },
});
