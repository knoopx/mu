import { describe, expect, test } from "bun:test";

import { HOST } from "../../../registry";
import { MAX_STEPS, MAX_STEP_CHARS } from "../../constants";
import { taskEntrySchema } from "./taskSchema";

interface Schema {
  type?: string;
  items?: unknown;
  minItems?: number;
  maxItems?: number;
  required?: string[];
  properties?: Record<string, unknown>;
  description?: string;
}

const toolParams = (name: string): Schema => {
  const [registered] = HOST.slots.tools.filter((tool) => tool.name === name);
  return registered.parameters as unknown as Schema;
};

describe("one entry schema", () => {
  test("the plan's steps are the entry the shared schema builds", () => {
    const steps = toolParams("plan").properties?.steps as Schema;
    const entry = taskEntrySchema("step", MAX_STEP_CHARS);

    expect(JSON.stringify(steps.items)).toBe(JSON.stringify(entry));
  });

  test("the entry is an item, or a bare line", () => {
    const entry = taskEntrySchema("step", MAX_STEP_CHARS) as unknown as {
      anyOf: Schema[];
      description: string;
    };

    const [item, line] = entry.anyOf;
    expect(item.properties?.content).toBeDefined();
    expect(item.properties?.status).toBeDefined();
    expect(item.required).toEqual(["content"]);
    expect((line as Schema).type).toBe("string");
    expect(entry.description).toContain("bare string");
  });

  test("the status words the answer reads back are the words the entry names", () => {
    const entry = taskEntrySchema("step", MAX_STEP_CHARS) as unknown as {
      anyOf: Schema[];
    };

    const status = entry.anyOf[0].properties?.status as Schema;
    for (const word of ["pending", "in_progress", "completed"]) {
      expect(status.description).toContain(word);
    }
  });

  test("the list keeps its bound, and the line keeps its measure", () => {
    const steps = toolParams("plan").properties?.steps as Schema;

    expect(steps.minItems).toBe(0);
    expect(steps.maxItems).toBe(MAX_STEPS);

    expect(JSON.stringify(steps.items)).toContain(
      `"maxLength":${MAX_STEP_CHARS}`,
    );
  });
});
