import { describe, expect, test } from "bun:test";
import { join } from "node:path";
import type {
  ExtensionAPI,
  ResourcesDiscoverEvent,
  ResourcesDiscoverResult,
} from "@earendil-works/pi-coding-agent";

import { MU_PROMPT_DIR } from "../constants";
import { muPromptsExtension } from "./extension";

type Discover = (event: ResourcesDiscoverEvent) => ResourcesDiscoverResult;

const piOf = (): { pi: ExtensionAPI; discover: Discover[] } => {
  const discover: Discover[] = [];
  const pi = {
    on: (event: string, handler: Discover): (() => void) => {
      if (event === "resources_discover") discover.push(handler);
      return () => undefined;
    },
  } as unknown as ExtensionAPI;
  return { pi, discover };
};

const at = (cwd: string): ResourcesDiscoverEvent => ({
  type: "resources_discover",
  cwd,
  reason: "startup",
});

describe("telling the session where mu's prompts stand", () => {
  test("the extension answers the one event that adds a prompt folder", () => {
    const { pi, discover } = piOf();
    muPromptsExtension()(pi);

    expect(discover).toHaveLength(1);
  });

  test("the path it hands is that folder, under the session's own folder", () => {
    const { pi, discover } = piOf();
    muPromptsExtension()(pi);

    const answer = discover[0]?.(at("/repo"));
    expect(answer?.promptPaths).toEqual([join("/repo", MU_PROMPT_DIR)]);
  });

  test("it names no skill and no theme, so nothing else is looked for", () => {
    const { pi, discover } = piOf();
    muPromptsExtension()(pi);

    const answer = discover[0]?.(at("/repo"));
    expect(answer?.skillPaths).toBeUndefined();
    expect(answer?.themePaths).toBeUndefined();
  });
});
