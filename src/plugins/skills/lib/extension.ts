import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";

import { indexOf } from "./answer";
import type { SkillStore } from "./store";

export function skillsExtension(store: SkillStore) {
  return (pi: ExtensionAPI): void => {
    pi.on("session_start", (_event, ctx) => {
      store.setSession(ctx.sessionManager.getSessionId());
      store.shelf();
    });

    pi.on("before_agent_start", (event) => {
      const index = indexOf(store.shelf());
      if (index.text === "") return undefined;
      return { systemPrompt: `${event.systemPrompt}\n\n${index.text}` };
    });
  };
}
