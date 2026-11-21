// One built-in command, stated in one place.
//
// A command's row in `help commands` carries its family, what stands behind it and
// the words it takes. Those used to sit in two places: the body in a list, and a
// table keyed by name beside it holding the family and the parameters. A name left
// out of that table answered `help` with an empty family and no parameters, and
// nothing noticed — `sort-by` sat that way for a whole release. So one call states
// every part of a command, and the families are a type rather than a word a file
// can misspell.
//
// The families are Nushell's own words for its own commands — `filters`, `strings`,
// `math`, `formats`, `viewers`, `filesystem`, `path`, `debug` and `conversions`,
// because these commands are its commands, so its words are the words the table
// shows. A command
// that asks mu something is categorised by the plugin that declared it, and that
// answer comes from the host, not from here.
import type { NuCall, NuCommand, NuParam } from "./api";

export type NuFamily =
  | "filters"
  | "strings"
  | "math"
  | "formats"
  | "viewers"
  | "filesystem"
  | "path"
  | "debug"
  | "conversions";

/** A command written here: built-in from then on, and stated whole. */
export const stated = (shape: {
  name: string;
  family: NuFamily;
  summary: string;
  params?: readonly NuParam[];
  run: NuCommand["run"];
}): NuCommand => ({
  name: shape.name,
  summary: shape.summary,
  category: shape.family,
  kind: "built-in",
  ...(shape.params === undefined ? {} : { params: shape.params }),
  run: shape.run,
});

/** One positional or value-taking word, in Nushell's shape. */
export const one = (
  name: string,
  type: string,
  required: boolean,
  description: string,
): NuParam => ({ name, type, required, description });

/** One switch: it stands on its own, and takes no following word. */
export const on = (
  name: string,
  description: string,
  short?: string,
): NuParam => ({
  name,
  type: "bool",
  required: false,
  description,
  ...(short === undefined ? {} : { short }),
});

/**
 * A switch the call was made with. Both spellings answer, and a switch that
 * swallowed the word after it — the shape an undeclared flag still takes — counts
 * as asked for too, so a snippet is never told it asked for nothing.
 */
export const asked = (
  call: NuCall,
  name: string,
  short?: string,
): boolean => {
  const long = call.flag(name);
  const letter = short === undefined ? undefined : call.flag(short);
  return long !== undefined && long !== false
    ? true
    : letter !== undefined && letter !== false;
};
