











import { createCommandSet } from "./set";
import type { CommandSet, CommandSource, NuCommand } from "./api";

const shared = createCommandSet();





export function registerCommands(...commands: readonly NuCommand[]): void {
  const held = new Set(shared.names());
  shared.add(...commands.filter((command) => !held.has(command.name.trim())));
}


export function sourceOf(commands: readonly NuCommand[]): CommandSource {
  return { commands: () => [...commands] };
}


export function commandsForSnippet(
  sources?: readonly CommandSource[],
): CommandSet {
  const set = createCommandSet();
  const given = (sources ?? []).flatMap((source) => source.commands());
  
  
  
  
  const handed = new Set(
    given.map((command) => (command?.name ?? "").trim()),
  );
  set.add(
    ...shared
      .names()
      .filter((name) => !handed.has(name))
      .map((name) => shared.find(name) as NuCommand),
  );
  set.add(...given);
  return set;
}


export function builtInNames(): string[] {
  return shared.names();
}
