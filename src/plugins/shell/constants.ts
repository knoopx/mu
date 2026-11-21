import type { IconName } from "adwaita-gpuix";

export const SHELL_PLUGIN = "shell";

export const SHELL_LABEL = "Shell";

export const SHELL_ICON: IconName = "terminal";

export const SHELL_KEY = "composer.shell";

/** The store keeps one command line per line, newest first, and stops here. */
export const SHELL_HISTORY_CAP = 120;
