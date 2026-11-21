// `help`, a built-in of the nu environment, in the shape Nushell's own `help`
// answers it.
//
//   help                 the shape of the place, and its help subcommands
//   help commands        every command here, one row each
//   help <name>          one command: its row, and its own advice
//   help --find <word>   the rows whose name or line carries a word
//
// A row carries `name`, `category`, `command_type`, `description` and `params` —
// the columns Nushell states, read off the command set the snippet runs in and off
// the command itself (`NuCommand.category`, `.kind`, `.params`). Nothing
// here keeps a second list of commands, and nothing here names a plugin: the host
// answers which plugin owns a name the app declares.
import { NuError, type NuCommand } from "./api";
import { listOf, nuOf, recordOf, type NuValue } from "../lib/values";

const SUBCOMMANDS: readonly { name: string; description: string }[] = [
  { name: "help commands", description: "Show help on the commands here." },
  { name: "help <name>", description: "Show help on one command." },
  {
    name: "help --find <word>",
    description: "Search every command's name and line for a word.",
  },
  { name: "help help", description: "Show this list." },
];

const rowOf = (command: NuCommand, extra: [string, NuValue][] = []): NuValue =>
  recordOf([
    ["name", nuOf(command.name)],
    ["category", nuOf(command.category ?? "")],
    ["command_type", nuOf(command.kind ?? "built-in")],
    ["description", nuOf(command.summary)],
    [
      "params",
      listOf(
        (command.params ?? []).map((param) =>
          recordOf([
            ["name", nuOf(param.name)],
            // A switch's one-letter spelling rides with it, the way Nushell states
            // `-r` beside `--raw`; a parameter with no short form states no `short`.
            ...(param.short === undefined
              ? []
              : ([["short", nuOf(param.short)]] as [string, NuValue][])),
            ["type", nuOf(param.type)],
            ["required", nuOf(param.required)],
            ["description", nuOf(param.description)],
          ]),
        ),
      ),
    ],
    ...extra,
  ]);

/**
 * The advice a plugin states beside its own command. These sentences used to
 * ride into the model's prompt with a declared tool; a command is not
 * declared, so they are answered to a snippet that asks about it. A built-in
 * states none, and its row is the plain one.
 */
const adviceOf = (command: NuCommand): [string, NuValue][] => {
  const words = (command.guidelines ?? []).filter((line) => line.trim() !== "");
  return words.length === 0
    ? []
    : [["guidance", listOf(words.map((line) => nuOf(line)))]];
};

const rowsOf = (commands: readonly NuCommand[]): NuValue =>
  listOf(commands.map((command) => rowOf(command)));

const carries = (command: NuCommand, word: string): boolean => {
  const needle = word.toLowerCase();
  const hay = [
    command.name,
    command.summary,
    ...(command.params ?? []).map((param) => param.name),
  ]
    .join(" ")
    .toLowerCase();
  return hay.includes(needle);
};

export const helpCommand: NuCommand = {
  name: "help",
  summary: "what this environment runs, and what one command takes",
  category: "debug",
  kind: "built-in",
  params: [
    {
      name: "...rest",
      type: "string",
      required: false,
      description: "a command name, or `commands`",
    },
  ],

  run(call) {
    const set = call.commands();

    // `help --find json` searches the whole table, the way Nushell's does.
    const word = call.flag("find");
    if (typeof word === "string" && word.trim() !== "")
      return rowsOf(
        set
          .names()
          .map((name) => set.find(name))
          .filter(
            (command) => command !== undefined && carries(command, word.trim()),
          ) as NuCommand[],
      );

    const words = call.positional.map((value) => String(value));
    const asked = words[0] ?? "";

    if (asked === "")
      return recordOf([
        [
          "this environment",
          nuOf("one Nushell-syntax pipeline over the commands mu declares"),
        ],
        ["usage", nuOf("help {commands | <name>} | help --find <word>")],
        [
          "subcommands",
          listOf(
            SUBCOMMANDS.map((sub) =>
              recordOf([
                ["name", nuOf(sub.name)],
                ["description", nuOf(sub.description)],
              ]),
            ),
          ),
        ],
      ]);

    if (asked === "help")
      return listOf(
        SUBCOMMANDS.map((sub) =>
          recordOf([
            ["name", nuOf(sub.name)],
            ["description", nuOf(sub.description)],
          ]),
        ),
      );

    if (asked === "commands" || asked === "command")
      return rowsOf(set.names().map((name) => set.find(name) as NuCommand));

    // A two-word command name arrives as two words, so `help from json` finds the
    // command rather than a name called `from`.
    const command = set.find(words.join(" ")) ?? set.find(asked);
    if (command === undefined)
      throw new NuError(
        `no command named ${JSON.stringify(asked)} here: this environment has commands, and no aliases or modules`,
        "help commands answers every name there is",
      );

    return rowOf(command, adviceOf(command));
  },
};
