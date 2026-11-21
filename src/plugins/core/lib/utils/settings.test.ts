import { fakeDisk } from "../../../../../test/disk";
import { describe, expect, test } from "vitest";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";

import { muSetting, muSettingsPath, writeMuSetting } from "./settings";

const scratch = (): string => fakeDisk.folder("mu-settings");

/** An environment that reaches no settings file of the machine running the test. */
const noSettings = (): NodeJS.ProcessEnv => ({
  HOME: scratch(),
  XDG_CONFIG_HOME: scratch(),
});

/** An environment whose config folder is `dir`, and nothing else. */
const configIs = (dir: string): NodeJS.ProcessEnv => ({
  HOME: scratch(),
  XDG_CONFIG_HOME: dir,
});

const readSettingsIn = (dir: string): Record<string, unknown> =>
  JSON.parse(readFileSync(join(dir, "settings.json"), "utf8")) as Record<
    string,
    unknown
  >;

const writeSettingsIn = (dir: string, body: unknown): void => {
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "settings.json"), JSON.stringify(body), "utf8");
};

const corruptConfig = (): string => {
  const config = scratch();
  mkdirSync(join(config, "mu"), { recursive: true });
  writeFileSync(join(config, "mu", "settings.json"), "{ not json", "utf8");
  return config;
};

describe("reading mu's own settings.json", () => {
  test("the one file read is the user's, under the config folder", () => {
    expect(muSettingsPath({ XDG_CONFIG_HOME: "/home/u/.config" })).toBe(
      join("/home/u/.config", "mu", "settings.json"),
    );
  });

  test("a key the user set answers, and a key nobody set is nothing", () => {
    const config = scratch();
    writeSettingsIn(join(config, "mu"), { planCompact: true });

    expect(muSetting("planCompact", configIs(config))).toBe(true);
    expect(muSetting("banners", configIs(config))).toBe(undefined);
  });

  test("no settings file answers nothing", () => {
    expect(muSetting("planCompact", noSettings())).toBe(undefined);
  });

  test("a folder's own settings.json is read by nothing", () => {
    const folder = scratch();
    writeSettingsIn(join(folder, ".mu"), { planCompact: false });
    const config = scratch();
    writeSettingsIn(join(config, "mu"), { planCompact: true });

    expect(muSetting("planCompact", configIs(config))).toBe(true);
  });
});

describe("writing one key of mu's own settings.json", () => {
  test("the user's file is written when no settings file exists", () => {
    const config = scratch();

    expect(writeMuSetting("planCompact", true, configIs(config))).toBe(
      join(config, "mu", "settings.json"),
    );
    expect(readSettingsIn(join(config, "mu"))).toEqual({ planCompact: true });
  });

  test("the write keeps the keys the file already holds", () => {
    const config = scratch();
    writeSettingsIn(join(config, "mu"), { banners: ["header"] });

    writeMuSetting("planCompact", true, configIs(config));

    expect(readSettingsIn(join(config, "mu"))).toEqual({
      banners: ["header"],
      planCompact: true,
    });
  });

  test("the write leaves a folder's own settings.json alone", () => {
    const folder = scratch();
    writeSettingsIn(join(folder, ".mu"), { planCompact: false });
    const env = configIs(scratch());

    writeMuSetting("planCompact", true, env);

    expect(readSettingsIn(join(env["XDG_CONFIG_HOME"]!, "mu"))).toEqual({
      planCompact: true,
    });
    expect(readSettingsIn(join(folder, ".mu"))).toEqual({ planCompact: false });
  });

  test("a settings file that is not json is not overwritten", () => {
    const config = corruptConfig();

    expect(() => writeMuSetting("planCompact", true, configIs(config))).toThrow(
      /no json object/,
    );
    expect(readFileSync(join(config, "mu", "settings.json"), "utf8")).toBe(
      "{ not json",
    );
  });

  test("a settings file that is not json is skipped, not fatal", () => {
    expect(muSetting("planCompact", configIs(corruptConfig()))).toBe(undefined);
  });
});
