import { describe, expect, test } from "bun:test";

import { toolsetsExtension } from "./extension";
import { TOOLSET_LIST_TOOL } from "../constants";
import type { ToolsetRecord } from "../types";

const CATALOG: ToolsetRecord[] = [
  {
    name: "food",
    summary: "a supermarket shelf, priced and labelled",
    size: 3185,
    tools: [
      { name: "mercadona-search", summary: "search Mercadona's shelf" },
      { name: "bonpreu-search", summary: "search Bonpreu's shelf" },
    ],
  },
  {
    name: "vcs",
    summary: "the jj working copy: history, diffs, conflicts, splits",
    size: 11336,
    tools: [{ name: "vcs-log", summary: "read the change log" }],
  },
];

interface RegisteredTool {
  name: string;
  description: string;
  parameters: { properties?: Record<string, unknown>; required?: string[] };
  prepareLoadout?: (loadout: unknown) => {
    descriptions?: Record<string, string>;
  };
  execute: (
    toolCallId: string,
    params: unknown,
    signal: AbortSignal | undefined,
    onUpdate: unknown,
    ctx: unknown,
  ) => Promise<{
    content: { text?: string }[];
    details: Record<string, unknown>;
  }>;
}

const piOf = () => {
  const registered: RegisteredTool[] = [];
  let active: string[] = [];
  let loading = true;

  const action = <T>(what: () => T): T => {
    if (loading)
      throw new Error(
        "Extension runtime not initialized. Action methods cannot be called during extension loading.",
      );
    return what();
  };

  return {
    registered,
    active: () => active,

    initialize: () => {
      loading = false;
    },
    api: {
      registerTool: (tool: RegisteredTool) => {
        registered.push(tool);
      },
      getActiveTools: () => action(() => [...active]),
      setActiveTools: (names: string[]) =>
        action(() => {
          active = [...names];
        }),
    },
  };
};

const LOADOUT = {
  declared: [],
  callable: [],
  registered: [],
  getExposure: () => "direct" as const,
  getNamespace: () => undefined,
  getPromptGuidelines: () => [],
};

const loaded = () => {
  const pi = piOf();
  toolsetsExtension(() => [...CATALOG])(pi.api as never);
  pi.initialize();
  const list = pi.registered.find((tool) => tool.name === TOOLSET_LIST_TOOL)!;
  return { pi, list };
};

describe("the door as an extension", () => {
  test("the factory registers the door before the runtime is initialised", () => {
    const pi = piOf();
    toolsetsExtension(() => [...CATALOG])(pi.api as never);

    expect(pi.registered.map((tool) => tool.name)).toEqual([TOOLSET_LIST_TOOL]);
  });

  test("the index is not read into the registration description", () => {
    const { list } = loaded();
    expect(list.description).not.toContain("food");
    expect(list.description).not.toContain("Toolsets are groups");
  });

  test("the index arrives on the loadout, current as of the active set", () => {
    const { pi, list } = loaded();
    const described = () =>
      list.prepareLoadout!(LOADOUT)?.descriptions?.[TOOLSET_LIST_TOOL] ?? "";

    expect(described()).toContain("2 groups, 0 loaded");
    expect(described()).toContain("food (2 tools): a supermarket shelf");

    pi.api.setActiveTools(["vcs-log"]);
    expect(described()).toContain("2 groups, 1 loaded");

    expect(described()).toContain("vcs (1 tool, loaded)");
  });

  test("the door takes no argument and answers every group, with the tools inside it", async () => {
    const { list } = loaded();
    expect(Object.keys(list.parameters.properties ?? {})).toEqual([]);
    expect(list.parameters.required ?? []).toEqual([]);

    const result = await list.execute(
      "call-4",
      {},
      undefined,
      undefined,
      undefined,
    );
    expect(result.details.status).toBe("ok");
    expect((result.details.rows as unknown[]).length).toBe(2);

    const text = result.content[0]?.text ?? "";
    expect(text).toContain("a supermarket shelf");
    expect(text).toContain("mercadona-search — search Mercadona's shelf");
    expect(text).toContain("vcs-log — read the change log");
  });
});
