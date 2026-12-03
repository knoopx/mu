// The set: commands looked up by name, and the call handed to one.
//
// Names are the only lookup, and the longest name the words start with wins, so
// `from json` beats `from`. A name that resolves to nothing is the environment's
// answer, and the refusal that follows names the commands that do exist.
import {
  NuError,
  type CommandSet,
  type NuCall,
  type NuCommand,
} from "./api";
import type { NuValue } from "../lib/values";

export function createCommandSet(): CommandSet {
  const commands = new Map<string, NuCommand>();

  return {
    add(...added: NuCommand[]): void {
      for (const command of added) {
        const name = command?.name?.trim() ?? "";
        if (name === "") throw new NuError("a command arrived with no name");
        if (commands.has(name))
          throw new NuError(`two commands share the name ${name}`);
        commands.set(name, command);
      }
    },
    find(name: string): NuCommand | undefined {
      return commands.get(name);
    },
    names(): string[] {
      return [...commands.keys()].sort();
    },
  };
}

/** The longest command name the words start with, so `from json` beats `from`. */
export function longestName(
  words: readonly string[],
  set: CommandSet,
): string[] {
  let match: string[] = [];
  for (let taken = words.length; taken >= 1; taken -= 1) {
    const candidate = words.slice(0, taken).join(" ");
    if (set.find(candidate) !== undefined) {
      match = words.slice(0, taken);
      break;
    }
  }
  return match.length > 0 ? match : words.slice(0, 1);
}

export function callOf(
  input: NuValue,
  positional: NuValue[],
  flags: Map<string, NuValue | boolean>,
  source: string,
  set?: CommandSet,
  /**
   * The run keeps the path of every file its commands read: a command that read
   * one says the path it read it at, so the band can name what those words are.
   */
  readFrom?: (path: string) => void,
): NuCall {
  return {
    input,
    positional,
    flags,

    readFrom: (path) => readFrom?.(path),
    commands(): CommandSet {
      return set ?? createCommandSet();
    },

    closure(): NuValue {
      const found = positional.find(
        (value) =>
          typeof value === "object" &&
          value !== null &&
          value.kind === "closure",
      );
      if (found === undefined)
        throw new NuError(`${source} wants a closure`, `each { |x| … }`);
      return found;
    },
    at(index: number, wanted: string): NuValue {
      const value = positional[index];
      if (value === undefined)
        throw new NuError(`${source} wants ${wanted}`, `${source} ${wanted}`);
      return value;
    },
    flag(name: string): NuValue | boolean | undefined {
      return flags.get(name);
    },
  };
}
