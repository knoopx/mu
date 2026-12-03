// The environment one snippet runs in.
//
// It starts empty and stays empty. That is the requirement this file exists to
// keep: the only commands a snippet can name are the built-ins registered here,
// and there are no built-ins until a plugin puts one up. So `ls`, `open`,
// `http get` and `where` are not blocked policies — they are names that resolve to
// nothing.
//
// Two kinds of thing reach a snippet. A built-in is registered once, by the plugin
// that wrote it. Anything else arrives as a `CommandSource`, which answers its
// commands per snippet — that is how the session's tools are had, and nothing in
// this folder knows what they are.
import { createCommandSet } from "./set";
import type { CommandSet, CommandSource, NuCommand } from "./api";

const shared = createCommandSet();

/** Commands written in this plugin: built-ins from then on. */
export function registerCommands(...commands: readonly NuCommand[]): void {
  shared.add(...commands);
}

/** A source of commands written out in place: a test's fixtures, a plugin's own set. */
export function sourceOf(commands: readonly NuCommand[]): CommandSource {
  return { commands: () => [...commands] };
}

/** The set one snippet runs in: the built-ins, plus the sources it was given. */
export function commandsForSnippet(
  sources?: readonly CommandSource[],
): CommandSet {
  const set = createCommandSet();
  const given = (sources ?? []).flatMap((source) => source.commands());
  // A test that runs one family hands that family in beside the built-ins that
  // already hold those names. The name arrives twice and means one command: the
  // copy handed in is the one that runs, and the built-in of that name steps
  // aside, so a stub gate is what a stub test reaches.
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

/** The names that are built-ins right now. */
export function builtInNames(): string[] {
  return shared.names();
}
