import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";

import { CATALOG_MAX_CHARS } from "../constants";
import { catalogOf } from "./catalog";
import { memoryStore } from "./store";

export const memoryExtension = (pi: ExtensionAPI): void => {
  pi.on("session_start", (_event, ctx) => {
    memoryStore.noteSession(ctx.sessionManager.getSessionId());
    memoryStore.reload();
  });

  pi.on("before_agent_start", (event) => {
    const state = memoryStore.ensureLoaded();
    const catalog = catalogOf(state.concepts, CATALOG_MAX_CHARS);
    if (catalog.text === "") return undefined;
    return { systemPrompt: `${event.systemPrompt}\n\n${catalog.text}` };
  });
};
