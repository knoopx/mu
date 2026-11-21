import { fakeDisk } from "../../../../test/disk";
import { describe, expect, test } from "vitest";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";

import { DEFAULT_MAX_FRAMES, MAX_MAX_FRAMES } from "../constants";
import { readSnapcompactConfig } from "./config";

const scratch = (): string => fakeDisk.folder("mu-snapcompact");

const envOf = (config: string): NodeJS.ProcessEnv => ({
  HOME: scratch(),
  XDG_CONFIG_HOME: config,
});

/** An environment whose one settings file names the archive switch. */
const envSetting = (value: unknown): NodeJS.ProcessEnv => {
  const config = scratch();
  mkdirSync(join(config, "mu"), { recursive: true });
  writeFileSync(
    join(config, "mu", "settings.json"),
    JSON.stringify({ snapcompact: value }),
    "utf8",
  );
  return envOf(config);
};

const noSettings = (): NodeJS.ProcessEnv => envOf(scratch());

describe("the archive switch in mu's own settings.json", () => {
  test("no settings file leaves the archive on with the default pages", () => {
    expect(readSnapcompactConfig(noSettings())).toEqual({
      enabled: true,
      maxFrames: DEFAULT_MAX_FRAMES,
      shapeVariant: null,
    });
  });

  test("a bare false turns the archive off", () => {
    expect(readSnapcompactConfig(envSetting(false)).enabled).toBe(false);
    expect(readSnapcompactConfig(envSetting(true)).enabled).toBe(true);
  });

  test("the detail beside the switch is read, and the switch stays on", () => {
    expect(
      readSnapcompactConfig(envSetting({ maxFrames: 40, shape: "wide" })),
    ).toEqual({ enabled: true, maxFrames: 40, shapeVariant: "wide" });
  });

  test("frames are kept inside the bound, and the auto shape asks for none", () => {
    expect(
      readSnapcompactConfig(envSetting({ maxFrames: 900 })).maxFrames,
    ).toBe(MAX_MAX_FRAMES);
    expect(readSnapcompactConfig(envSetting({ maxFrames: 0 })).maxFrames).toBe(
      1,
    );
    expect(
      readSnapcompactConfig(envSetting({ maxFrames: "many" })).maxFrames,
    ).toBe(DEFAULT_MAX_FRAMES);
    expect(readSnapcompactConfig(envSetting({ shape: "auto" }))).toEqual({
      enabled: true,
      maxFrames: DEFAULT_MAX_FRAMES,
      shapeVariant: null,
    });
  });
});
