// Who a command belongs to, and what its own plugin states beside it.
//
// The host answers both from the registration: every plugin registers its own
// commands, so the plugin that registered one *is* its category, and nothing
// under `nu` has to name another plugin or read a tool's name for a hint. The
// plugin captures the answers once, at registration, and its tool reads them
// per snippet.
import type { PluginApi } from "../../lib/plugin/host";

const UNKNOWN = "mu";

let stated: PluginApi["commands"] | undefined;

/** Called by the nu plugin with the host's own answers. */
export function declareOwner(api: PluginApi["commands"]): void {
  stated = api;
}

/** The plugin a tool belongs to, or `mu` when nothing claimed it. */
export function ownerOf(toolName: string): string {
  const answer = (stated?.owner(toolName) ?? "").trim();
  return answer === "" ? UNKNOWN : answer;
}

/**
 * The advice a plugin states beside its own command, in its own sentences. A
 * command is not declared to the model, so this is how those words reach a
 * snippet: `help <name>` answers them. Nothing is stated for a built-in, and
 * nothing is stated for a name no plugin registered.
 */
export function guidelinesOf(commandName: string): string[] {
  const words = stated?.guidelines(commandName) ?? [];
  return Array.isArray(words) ? [...words] : [];
}
