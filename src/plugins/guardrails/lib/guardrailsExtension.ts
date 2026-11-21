import type {
  ExtensionAPI,
  ExtensionFactory,
} from "@earendil-works/pi-coding-agent";

import { blockReasonOf, evaluateToolCall, warmGuardrails } from "./engine";
import { guardrailsStore } from "./store";
import { subscribeRuntime } from "../../core/lib/languages/runtime";

let started = false;

export function reloadGuardrails(): string {
  return guardrailsStore.refresh();
}

function startGuardrails(): void {
  if (started) return;
  started = true;
  subscribeRuntime((state) => guardrailsStore.setEngine(state));
  reloadGuardrails();
}

export const guardrailsExtension: ExtensionFactory = (pi: ExtensionAPI) => {
  startGuardrails();

  pi.on("session_start", (_event, ctx) => {
    guardrailsStore.noteSession(ctx.sessionManager.getSessionId());
    void warmGuardrails();
  });

  pi.on("tool_call", async (event) => {
    const evaluation = await evaluateToolCall({
      toolName: event.toolName,
      toolCallId: event.toolCallId,
      input: event.input as Record<string, unknown>,
    });
    guardrailsStore.record(evaluation.hits);
    const primary = evaluation.primary;
    if (primary === null) return undefined;
    return { block: true, reason: blockReasonOf(primary) };
  });
};
