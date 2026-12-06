// `do`, read off `crates/nu-cmd-lang/src/core_commands/do_.rs`.
//
// Nushell puts `do` in `Category::Core` rather than in one of the families the
// command files here are sorted by, and this file is that category: the words
// that are part of the language rather than a kind of data. mu had none of
// them, so `do { 1 + 1 }` was refused as a missing command name - a snippet
// Nushell runs was told the word did not exist.
//
// Three of Nushell's four switches have nothing here to point at, and each one
// says so rather than being read and ignored:
//
//   `--ignore-errors`  runs, and the refusal is swallowed. This one works.
//   `--capture-errors` answers the error as a value. mu has no error value -
//                      `lib/values.ts` says so by name - so there is nothing
//                      to answer with.
//   `--env`            keeps the environment the closure defined. mu refuses
//                      `$env` by name, so no closure here defines one.
import { NuError, type NuCall, type NuCommand } from "./api";
import { asked, on, one, stated } from "./define";
import { isClosure, type NuValue } from "../lib/values";

/** The words after the closure: `do {|x| $x + $y } 77 100` takes two of them. */
function parametersOf(call: NuCall): NuValue[] {
  return call.positional.filter((value) => !isClosure(value));
}

export const CORE_COMMANDS: readonly NuCommand[] = [
  stated({
    name: "do",
    family: "core",
    summary: "the closure run, with the words after it as its parameters",
    params: [
      one("closure", "closure", true, "the closure to run"),
      on("ignore-errors", "Ignore errors as the closure runs", "i"),
      on("capture-errors", "Catch errors as the closure runs, and return them", "c"),
      on("env", "Keep the environment defined inside the command"),
      {
        name: "rest",
        type: "any",
        required: false,
        description: "the parameter(s) for the closure",
      },
    ],
    // `do {|x:int| 100 + $x } 77` answers 177 and `77 | do { 100 + $in }`
    // answers the same, so the words after the closure are its parameters when
    // there are any and `$in` is the pipeline's input when there are not.
    run: async (call) => {
      const closure = call.closure();
      if (!isClosure(closure))
        throw new NuError("do wants a closure", "e.g. do { 1 + 1 }");

      if (asked(call, "capture-errors", "c"))
        throw new NuError(
          "`--capture-errors` is not available here",
          "it answers the error as a value, and this environment has no error value",
        );
      if (asked(call, "env"))
        throw new NuError(
          "`--env` is not available here",
          "it keeps the environment a closure defined, and this environment refuses `$env`",
        );

      const asks = parametersOf(call);
      const run = async (): Promise<NuValue> =>
        asks.length === 0
          ? closure.call([call.input])
          : closure.call([...asks, call.input]);

      // `--ignore-errors` swallows what the closure raises, and the snippet
      // answers nothing - which is what `do --ignore-errors { nope }` answers
      // in the real shell.
      try {
        return await run();
      } catch (cause: unknown) {
        if (cause instanceof NuError && asked(call, "ignore-errors", "i")) return null;
        throw cause;
      }
    },
  }),
];