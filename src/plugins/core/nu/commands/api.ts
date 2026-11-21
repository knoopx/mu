// The command API: what a command is, what a call carries, and what a source of
// commands has to answer.
//
// This is the whole contract of the commands half of the plugin, and it is written
// in command words only. Nothing here names a pi tool, a schema, a model or a
// session: a command has a name, a line, a category, parameters and a way to run;
// a call carries an input, words and flags; a source answers commands. Anything
// that wants commands out of something else — the tools half does — implements
// `CommandSource` and imports nothing further from that side.
//
// The environment starts with no commands at all, so a snippet runs in a blank
// shell: `ls` is not a blocked command, it is a name that resolves to nothing.
// That is the difference between this and a Nushell with a policy on top — there
// is nothing to take away.
import type { NuValue } from "../lib/values";

export class NuError extends Error {
  readonly hint?: string;

  constructor(message: string, hint?: string) {
    super(message);
    this.name = "NuError";
    this.hint = hint;
  }
}

/** One parameter, stated the way Nushell states one. */
export interface NuParam {
  name: string;

  /** `bool` means a switch: it stands on its own and takes no following word.
   * That is what the run reads this type for, not only what `help` prints. */
  type: string;

  required: boolean;

  description: string;

  /** The one-letter spelling of a switch, as Nushell states it beside the long
   * one: `-r` beside `--raw`. The run needs it to know that the word after
   * `-r` is an argument and not a value for it. */
  short?: string;
}

/** One call: the pipeline's input, the positional arguments, and the flags. */
export interface NuCall {
  input: NuValue;
  positional: NuValue[];
  flags: Map<string, NuValue | boolean>;

  /** The first positional that is a closure, which most data commands want. */
  closure(): NuValue;
  /** Positional `index`, or a refusal naming the command and what it wanted. */
  at(index: number, wanted: string): NuValue;
  flag(name: string): NuValue | boolean | undefined;

  /**
   * Say that this call read a file, as the path it read it at. The run keeps
   * those paths, so a page of answer words can be named by the file they were
   * read from. A call that read nothing says nothing.
   */
  readFrom(path: string): void;

  /** The commands this snippet runs in: the built-ins and its own `def`s. */
  commands(): CommandSet;
}

export interface NuCommand {
  name: string;

  summary: string;

  /** The command's own word for what it belongs to: Nushell's `filters`,
   * `formats`, `debug` for the shaping built-ins, and the mu domain — `github`,
   * `vcs`, `symbols`, `memory` — for a command that asks mu something. */
  category?: string;

  /** What stands behind the command, which `help commands` shows as
   * `command_type`: `built-in` for one written here, `declared` for one the app
   * declares and the session runs when the snippet asks it. */
  kind?: string;

  /** The parameters, the way `help commands` states them. */
  params?: readonly NuParam[];

  /**
   * What the command's own maker says beside it, in its own sentences.
   * `help <name>` answers them; a call never reads them.
   */
  guidelines?: readonly string[];

  // A command that asks something outside the snippet comes back on a promise.
  // The pipeline awaits it, so a snippet cannot tell the two kinds apart.
  run(call: NuCall): NuValue | Promise<NuValue>;
}

export interface CommandSet {
  add(...commands: NuCommand[]): void;

  /** The command a name resolves to, or undefined. */
  find(name: string): NuCommand | undefined;

  names(): string[];
}

/**
 * Something that can supply commands to a snippet's environment.
 *
 * This is the seam, and it is one method wide. The tools half implements it for
 * the tools this conversation has; the commands half only ever calls it, so a
 * command's maker never reads a tool's schema and a tool's reader never learns
 * what a command looks like.
 */
export interface CommandSource {
  /** The commands to have for one snippet. Called once per snippet. */
  commands(): NuCommand[];
}
