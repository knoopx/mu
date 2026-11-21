import type { IconName } from "adwaita-gpuix";

export const PROMPTS_PLUGIN = "prompts";

export const PROMPTS_ICON: IconName = "prompt-suggestion";

export const PROMPT_ICON: IconName = "text-snippet";

/**
 * The folders a folder's prompt files stand in, read in this order.
 *
 * pi only ever looks in its own. The mu one reaches the session through this
 * plugin's extension, and the palette and the banner see both.
 */
export const PROMPT_DIRS: readonly string[] = [".pi/prompts", ".mu/prompts"];

/** The folder pi would never read on its own. */
export const MU_PROMPT_DIR = ".mu/prompts";

export const MAX_PROMPT_COMMANDS = 32;

export const PROMPT_COMMAND_NAMESPACE = "prompt";

/** pi says a first line this long, and cuts it, when the file writes no description. */
export const MAX_DESCRIPTION_CHARS = 60;
