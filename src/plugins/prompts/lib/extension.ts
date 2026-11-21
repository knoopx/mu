import { join } from "node:path";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";

import { MU_PROMPT_DIR } from "../constants";

/**
 * pi reads its own prompt folder and never mu's.
 *
 * Answering `resources_discover` hands the session the path, so a template in
 * mu's folder expands there exactly as one in pi's does, and the banner reads
 * it back from the session like any other.
 */
export function muPromptsExtension() {
  return (pi: ExtensionAPI): void => {
    pi.on("resources_discover", (event) => ({
      promptPaths: [join(event.cwd, MU_PROMPT_DIR)],
    }));
  };
}
