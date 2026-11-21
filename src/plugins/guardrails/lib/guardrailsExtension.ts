import type {
  ExtensionAPI,
  ExtensionFactory,
} from "@earendil-works/pi-coding-agent";
import {
  BLOCK_MARK,
  gateExternalPrograms,
  snippetOf,
} from "./externalCommands";
import { guardrailsStore } from "./store";

/** Reads the one table again: the answers the person gave stand there. */
export function reloadGuardrails(): string {
  return guardrailsStore.refresh();
}

export const guardrailsExtension: ExtensionFactory = (pi: ExtensionAPI) => {
  reloadGuardrails();

  pi.on("session_start", (_event, ctx) => {
    guardrailsStore.noteSession(ctx.sessionManager.getSessionId());
    guardrailsStore.refresh();
  });

  pi.on("tool_call", async (event) => {
    const input = event.input as Record<string, unknown> | undefined;

    // A program outside mu is put to the person before it starts.
    // Their answer — allow or block, this time, this session, permanently — is
    // what clears a program, and no rule speaks for a program nobody allowed. The
    // programs cleared here are the only thing the interpreter accepts a caret
    // call past, so a call the gate never looked at is a call that starts
    // nothing.
    const gate = await gateExternalPrograms(snippetOf(input), event.toolCallId);
    if (gate.blocked !== "")
      return { block: true, reason: `${BLOCK_MARK}: ${gate.blocked}` };

    // Guardrails guard the programs a pipeline starts. Nothing here reads a
    // pipeline for shapes any more: the person's yes or no about a program is
    // the whole policy, and it stands in one table.
    return undefined;
  });
};
