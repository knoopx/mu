import type { CommandSurface } from "../../core/lib/plugin/manifest";
import { PROMPT_COMMAND_NAMESPACE, PROMPT_ICON } from "../constants";
import { readTemplates, type PromptFile } from "./templates";

const commandNameOf = (template: PromptFile): string =>
  `${PROMPT_COMMAND_NAMESPACE}:${template.name}`;

export const templateCommandOf = (template: PromptFile): CommandSurface => ({
  name: commandNameOf(template),

  description: template.description,

  icon: PROMPT_ICON,

  instruction: template.body,
});

/**
 * One palette command per prompt file the folder writes. Picking the row sends
 * the file's own words to the agent, so the composer never holds a line that
 * has to be expanded before it means anything.
 *
 * `taken` is what the app already calls its own: a template that answers to a
 * held name yields the command list to it, and stays a prompt the banner shows.
 */
export function templateCommandsOf(
  root: string,
  taken: readonly string[] = [],
): CommandSurface[] {
  const held = new Set(
    taken
      .map((name) => name.trim().toLowerCase())
      .filter((name) => name !== ""),
  );
  return (
    readTemplates(root)
      .filter((template) => !held.has(template.name.toLowerCase()))
      // A file with nothing under its front matter has no words to send.
      .filter((template) => template.body.trim() !== "")
      .map(templateCommandOf)
  );
}
