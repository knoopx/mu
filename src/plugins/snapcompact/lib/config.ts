import { muSetting } from "../../core/lib/utils/settings";
import {
  AUTO_SHAPE,
  DEFAULT_MAX_FRAMES,
  MAX_MAX_FRAMES,
  MIN_MAX_FRAMES,
  SETTING_KEY,
} from "../constants";
import type { SnapcompactConfig } from "../types";

const clampFrames = (value: unknown): number => {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return DEFAULT_MAX_FRAMES;
  }
  return Math.min(MAX_MAX_FRAMES, Math.max(MIN_MAX_FRAMES, Math.round(value)));
};

const variantOf = (value: unknown): string | null => {
  if (typeof value !== "string") return null;
  const variant = value.trim();
  return variant === "" || variant === AUTO_SHAPE ? null : variant;
};

/** The switch in mu's own settings.json: a bare `false` turns the archive off,
 * and an object sets the detail beside it. */
function settingOf(raw: unknown): Record<string, unknown> {
  if (typeof raw === "boolean") return { enabled: raw };
  if (raw === null || typeof raw !== "object" || Array.isArray(raw)) return {};
  return raw as Record<string, unknown>;
}

export function readSnapcompactConfig(
  env: NodeJS.ProcessEnv = process.env,
): SnapcompactConfig {
  const setting = settingOf(muSetting(SETTING_KEY, env));

  return {
    enabled:
      setting["enabled"] === undefined ? true : setting["enabled"] === true,
    maxFrames: clampFrames(setting["maxFrames"]),
    shapeVariant: variantOf(setting["shape"]),
  };
}
