import { fakeDisk } from "../../../../../test/disk";
import { afterEach, describe, expect, test } from "vitest";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";

import {
  AUTO_FORMAT_KEY,
  AUTO_LINT_KEY,
  FORMAT_OFF_NOTE,
  FORMAT_ON_NOTE,
  LINT_OFF_NOTE,
  LINT_ON_NOTE,
  checkSwitches,
  readCheckSetting,
  sourcesToRun,
} from "./switches";
import type { CheckSources } from "./types";

const scratch = (): string => fakeDisk.folder("mu-check-switches");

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

/** A config folder whose one settings file holds `body`, with its environment. */
const configWith = (
  body: Record<string, unknown>,
): { config: string; env: NodeJS.ProcessEnv } => {
  const config = scratch();
  mkdirSync(join(config, "mu"), { recursive: true });
  writeFileSync(settingFile(config), JSON.stringify(body), "utf8");
  return { config, env: envOf(config) };
};

const savedIn = (config: string): Record<string, unknown> =>
  JSON.parse(readFileSync(settingFile(config), "utf8")) as Record<
    string,
    unknown
  >;

const formatter = {
  id: "write-files",
  handles: () => true,
  format: async () => undefined,
};

const linter = {
  id: "find-types",
  handles: () => true,
  lint: async () => null,
};

const sourcesOf = (): CheckSources => ({
  formatters: [formatter],
  linters: [linter],
});

afterEach(() => {
  checkSwitches.startFrom(noSettings());
});

describe("the switches as the settings file leaves them", () => {
  test("no file naming a switch leaves it off", () => {
    expect(readCheckSetting(AUTO_FORMAT_KEY, noSettings())).toBe(false);
    expect(readCheckSetting(AUTO_LINT_KEY, noSettings())).toBe(false);
  });

  test("the settings file turns a switch on where it says true", () => {
    expect(
      readCheckSetting(AUTO_LINT_KEY, configWith({ autoLint: true }).env),
    ).toBe(true);
    expect(
      readCheckSetting(AUTO_FORMAT_KEY, configWith({ autoFormat: true }).env),
    ).toBe(true);
  });

  test("a value that is not the word true leaves the switch off", () => {
    expect(
      readCheckSetting(AUTO_LINT_KEY, configWith({ autoLint: "yes" }).env),
    ).toBe(false);
    expect(
      readCheckSetting(AUTO_FORMAT_KEY, configWith({ autoFormat: false }).env),
    ).toBe(false);
  });

  test("a start takes both switches from the settings file", () => {
    checkSwitches.startFrom(
      configWith({ autoFormat: true, autoLint: true }).env,
    );

    expect(checkSwitches.format).toBe(true);
    expect(checkSwitches.lint).toBe(true);
  });
});

describe("the command that moves a switch", () => {
  test("a switch on says what started, and saves it for the next start", () => {
    const config = scratch();
    const env = envOf(config);

    expect(checkSwitches.format).toBe(false);
    expect(checkSwitches.toggleFormat(env)).toBe(FORMAT_ON_NOTE);
    expect(checkSwitches.format).toBe(true);

    expect(savedIn(config)).toEqual({ autoFormat: true });
    expect(readCheckSetting(AUTO_FORMAT_KEY, env)).toBe(true);
  });

  test("a switch back off says what stopped, and saves that too", () => {
    const { config, env } = configWith({ autoFormat: true });

    checkSwitches.startFrom(env);
    expect(checkSwitches.toggleFormat(env)).toBe(FORMAT_OFF_NOTE);
    expect(checkSwitches.format).toBe(false);

    expect(savedIn(config)).toEqual({ autoFormat: false });
    expect(readCheckSetting(AUTO_FORMAT_KEY, env)).toBe(false);
  });

  test("the lint switch saves its own key, and leaves the format key alone", () => {
    const config = scratch();
    const env = envOf(config);

    expect(checkSwitches.toggleFormat(env)).toBe(FORMAT_ON_NOTE);
    expect(checkSwitches.toggleLint(env)).toBe(LINT_ON_NOTE);

    expect(savedIn(config)).toEqual({ autoFormat: true, autoLint: true });
    expect(readCheckSetting(AUTO_LINT_KEY, env)).toBe(true);
  });

  test("the save keeps the other keys of the file it writes into", () => {
    const { config, env } = configWith({ banners: ["header"] });

    checkSwitches.toggleLint(env);

    expect(savedIn(config)).toEqual({ banners: ["header"], autoLint: true });
  });

  test("moving one switch leaves the other where it stood", () => {
    const env = noSettings();

    checkSwitches.toggleLint(env);
    expect(checkSwitches.format).toBe(false);

    checkSwitches.toggleFormat(env);
    expect(checkSwitches.lint).toBe(true);
  });

  test("a settings file mu cannot write still moves the switch", () => {
    const config = scratch();
    mkdirSync(join(config, "mu"), { recursive: true });
    writeFileSync(settingFile(config), "{ not json", "utf8");

    expect(checkSwitches.toggleFormat(envOf(config))).toBe(FORMAT_ON_NOTE);
    expect(checkSwitches.format).toBe(true);
    expect(readFileSync(settingFile(config), "utf8")).toBe("{ not json");
  });
});

describe("the checks the switches leave standing", () => {
  test("both switches off leave nothing to run", () => {
    expect(sourcesToRun(sourcesOf())).toEqual({ formatters: [], linters: [] });
  });

  test("auto-format on keeps every formatter and drops the linters", () => {
    checkSwitches.format = true;

    expect(sourcesToRun(sourcesOf())).toEqual({
      formatters: [formatter],
      linters: [],
    });
  });

  test("auto-lint on keeps every linter and drops the formatters", () => {
    checkSwitches.lint = true;

    expect(sourcesToRun(sourcesOf())).toEqual({
      formatters: [],
      linters: [linter],
    });
  });

  test("both switches on run the formatter before the linters", () => {
    checkSwitches.format = true;
    checkSwitches.lint = true;

    expect(sourcesToRun(sourcesOf())).toEqual(sourcesOf());
  });
});
