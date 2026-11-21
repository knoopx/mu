import { afterEach, describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";

import { emptyWork } from "./work";
import { planOf } from "./steps";
import {
  OFF_NOTE,
  ON_NOTE,
  newlyStartedSteps,
  readStepCompactionSetting,
  stepCompaction,
} from "./planCompact";
import type { PlanSnapshot } from "../types";

const scratch = (): string => mkdtempSync(join(tmpdir(), "mu-plan-compact-"));

/** An environment that reaches no settings file of the machine running the test. */
const noSettings = (): NodeJS.ProcessEnv => ({
  HOME: scratch(),
  XDG_CONFIG_HOME: scratch(),
});

const settingFile = (config: string): string =>
  join(config, "mu", "settings.json");

const envOf = (config: string): NodeJS.ProcessEnv => ({
  HOME: scratch(),
  XDG_CONFIG_HOME: config,
});

/** A config folder whose one settings file holds `planCompact: value`. */
const configWith = (
  value: unknown,
): { config: string; env: NodeJS.ProcessEnv } => {
  const config = scratch();
  mkdirSync(join(config, "mu"), { recursive: true });
  writeFileSync(
    settingFile(config),
    JSON.stringify({ planCompact: value }),
    "utf8",
  );
  return { config, env: envOf(config) };
};

const savedIn = (config: string): Record<string, unknown> =>
  JSON.parse(readFileSync(settingFile(config), "utf8")) as Record<
    string,
    unknown
  >;

const step = (content: string, status?: string): Record<string, unknown> =>
  status === undefined ? { content } : { content, status };

const wrote = (steps: readonly unknown[]): readonly unknown[] =>
  planOf({ steps: steps as never[] }).steps;

const list = (...plans: Array<readonly unknown[]>): PlanSnapshot[] =>
  plans.map((steps, at) => ({
    at: 1_700_000_000_000 + at,
    steps: wrote(steps) as never,
    work: emptyWork(),
  }));

afterEach(() => {
  stepCompaction.startFrom(false);
});

describe("the switch that compacts on a new step", () => {
  test("a session takes the switch from settings.json", () => {
    expect(readStepCompactionSetting(configWith(true).env)).toBe(true);
    expect(readStepCompactionSetting(configWith(false).env)).toBe(false);
  });

  test("no settings file, and a value that is not the word true, leave it off", () => {
    expect(readStepCompactionSetting(noSettings())).toBe(false);
    expect(readStepCompactionSetting(configWith("yes").env)).toBe(false);
  });

  test("the command saves the switch so the next session starts with it", () => {
    const config = scratch();
    const env = envOf(config);

    expect(stepCompaction.on).toBe(false);
    expect(stepCompaction.toggle(env)).toBe(ON_NOTE);
    expect(stepCompaction.on).toBe(true);

    expect(savedIn(config)).toEqual({ planCompact: true });
    expect(readStepCompactionSetting(env)).toBe(true);
  });

  test("the write keeps the other keys of the file it saves into", () => {
    const config = scratch();
    mkdirSync(join(config, "mu"), { recursive: true });
    writeFileSync(
      settingFile(config),
      JSON.stringify({ banners: ["header"] }),
      "utf8",
    );

    stepCompaction.toggle(envOf(config));

    expect(savedIn(config)).toEqual({ banners: ["header"], planCompact: true });
  });

  test("a switch mu cannot save still moves for this session", () => {
    const config = scratch();
    mkdirSync(join(config, "mu"), { recursive: true });
    writeFileSync(settingFile(config), "{ not json", "utf8");

    expect(stepCompaction.toggle(envOf(config))).toBe(ON_NOTE);
    expect(stepCompaction.on).toBe(true);
    expect(readFileSync(settingFile(config), "utf8")).toBe("{ not json");
  });

  test("the second move saves the switch off again", () => {
    const config = scratch();
    const env = envOf(config);

    stepCompaction.toggle(env);
    expect(stepCompaction.toggle(env)).toBe(OFF_NOTE);

    expect(savedIn(config)).toEqual({ planCompact: false });
    expect(readStepCompactionSetting(env)).toBe(false);
  });

  test("a session starts from settings.json whatever the last session left", () => {
    stepCompaction.toggle(noSettings());
    stepCompaction.startFrom(false);

    expect(stepCompaction.on).toBe(false);
  });
});

describe("which write-down started a step", () => {
  test("no write-down at all started nothing", () => {
    expect(newlyStartedSteps([])).toEqual([]);
  });

  test("the first write-down counts the steps it starts", () => {
    const [started] = newlyStartedSteps(
      list([step("read the state", "in_progress"), "draw it"]),
    );

    expect(started?.content).toBe("read the state");
  });

  test("a write-down that moves the work to the next step names it", () => {
    const started = newlyStartedSteps(
      list(
        [step("read the state", "in_progress")],
        [step("read the state", "completed"), step("draw it", "in_progress")],
      ),
    );

    expect(started.map((one) => one.content)).toEqual(["draw it"]);
  });

  test("a write-down that only finishes a step names none", () => {
    expect(
      newlyStartedSteps(
        list(
          [step("read the state", "in_progress")],
          [step("read the state", "completed")],
        ),
      ),
    ).toEqual([]);
  });

  test("a step that was already running is not started again", () => {
    expect(
      newlyStartedSteps(
        list(
          [step("read the state", "in_progress")],
          [step("read the state", "in_progress"), "draw it"],
        ),
      ),
    ).toEqual([]);
  });
});
