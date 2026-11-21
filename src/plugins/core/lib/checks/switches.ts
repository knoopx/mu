import { muSetting, writeMuSetting } from "../utils/settings";
import type { CheckSources } from "./types";

export const AUTO_FORMAT_KEY = "autoFormat";

export const AUTO_LINT_KEY = "autoLint";

export const FORMAT_ON_NOTE =
  "auto-format is on — mu formats every file it writes or edits";

export const FORMAT_OFF_NOTE =
  "auto-format is off — mu leaves a written file as the write left it";

export const LINT_ON_NOTE =
  "auto-lint is on — mu checks every file it writes or edits";

export const LINT_OFF_NOTE =
  "auto-lint is off — mu reports findings only from a check you ask for";

export function readCheckSetting(
  key: string,
  env: NodeJS.ProcessEnv = process.env,
): boolean {
  return muSetting(key, env) === true;
}

function save(key: string, on: boolean, env: NodeJS.ProcessEnv) {
  try {
    writeMuSetting(key, on, env);
  } catch {}
}

export const checkSwitches = {
  format: false,

  lint: false,

  startFrom(env: NodeJS.ProcessEnv = process.env): void {
    this.format = readCheckSetting(AUTO_FORMAT_KEY, env);
    this.lint = readCheckSetting(AUTO_LINT_KEY, env);
  },

  toggleFormat(env: NodeJS.ProcessEnv = process.env): string {
    this.format = !this.format;
    save(AUTO_FORMAT_KEY, this.format, env);
    return this.format ? FORMAT_ON_NOTE : FORMAT_OFF_NOTE;
  },

  toggleLint(env: NodeJS.ProcessEnv = process.env): string {
    this.lint = !this.lint;
    save(AUTO_LINT_KEY, this.lint, env);
    return this.lint ? LINT_ON_NOTE : LINT_OFF_NOTE;
  },
};

export function sourcesToRun(sources: CheckSources): CheckSources {
  return {
    formatters: checkSwitches.format ? sources.formatters : [],
    linters: checkSwitches.lint ? sources.linters : [],
  };
}
