// The tool API: what the session offers a tool, in tool words.
//
// A tool is handed a context when it is called — the other tools this conversation
// has, and the session's own way to run one. This file is the only place under
// `nu` that reads that context, so the rest of the plugin works with a
// `ToolSession` of this plugin's naming, and a change to the harness lands in one
// file.
//
// A tool call is not a shortcut around the session: `execute` is the same call the
// model makes, so the same validation, hooks, permission checks and guardrails
// apply to whatever a command ends up asking.
import { ownerOf } from "./ownership";
import type { NuParam } from "../commands/api";

/** A tool as the session declares it: the parts a tool is known by. */
export interface DeclaredCommand {
  name: string;
  label?: string;
  description?: string;
  promptSnippet?: string;
  /** The parameters as the command stated them, when it declared the command api. */
  params?: readonly NuParam[];
  parameters?: {
    properties?: Record<string, unknown>;
    required?: string[];
  };
}

/** The session, as a tool sees it. */
export interface ToolSession {
  /** The tools this conversation has. */
  tools: readonly DeclaredCommand[];

  /** Which plugin a tool belongs to. */
  owner(toolName: string): string;

  /** The session's own way to run a tool. */
  execute(name: string, args: unknown): Promise<unknown>;
}

/** The context a tool call arrives with, as far as this plugin reads it. */
export interface CallContext {
  tools: readonly unknown[];
  executeTool(
    name: string,
    args: unknown,
    options?: { signal?: AbortSignal },
  ): Promise<unknown>;
}

/** The session behind one tool call. */
export function sessionFrom(ctx: CallContext, signal?: AbortSignal): ToolSession {
  return {
    tools: ctx.tools.map((tool) => {
      const declared = tool as DeclaredCommand;
      return {
        name: declared.name,
        label: declared.label,
        description: declared.description,
        promptSnippet: declared.promptSnippet,
        params: declared.params,
        parameters: declared.parameters,
      };
    }),
    // A tool's category is the plugin that registered it, answered by the host.
    owner: ownerOf,
    execute: (name, args) => ctx.executeTool(name, args, { signal }),
  };
}
