import type { PluginApi } from "../lib/plugin/host";
import { NuToolRows } from "./components/NuToolRows";
import { MAX_LIST_ROWS, MAX_OPEN_BYTES, NU_ICON, NU_TOOL } from "./constants";
import { builtInNames, registerCommands } from "./commands/environment";
import { CORE_COMMANDS } from "./commands/core";
import { FILTER_COMMANDS } from "./commands/filters";
import { SET_COMMANDS } from "./commands/sets";
import { SHAPING_COMMANDS, WALK_COMMANDS } from "./commands/shaping";
import { COMBINE_COMMANDS, ROW_COMMANDS } from "./commands/rows";
import { PATH_COMMANDS } from "./commands/paths";
import { STRING_COMMANDS, TEXT_COMMANDS } from "./commands/strings";
import { COLUMN_COMMANDS } from "./commands/columns";
import { CONVERSION_COMMANDS } from "./commands/conversions";
import { MATH_COMMANDS, ROW_MATH_COMMANDS } from "./commands/math";
import { FORMAT_COMMANDS } from "./commands/formats";
import { fileCommands } from "./commands/files";
import { fileGate } from "./tools/fileGateway";
import { helpCommand } from "./commands/help";
import type { NuCommand } from "./commands/api";
import { declareOwner } from "./tools/ownership";
import { isNuCommand, nuPreviewOf } from "./lib/view";
import { nuTool } from "./tools/nu";

// The interpreter, stood up inside the core plugin. It is not a plugin of its own:
// this app hands the model one name, and a name the model always reaches is part of
// the window, not a part the person switches off.
//
// Two APIs, and one seam between them.
//
// `commands/` is the command API: what a command is (`api.ts`), the set one is
// looked up in (`set.ts`), how a call's words become an argument bag and an
// answer's words become a value (`args.ts`), the environment a snippet runs in
// (`environment.ts`), how one built-in is stated (`define.ts`), and the commands
// written here — `shaping.ts` and `rows.ts` for the filters, `strings.ts`,
// `math.ts`, `formats.ts`, `files.ts`, `conversions.ts`,
// `paths.ts`, and `help.ts`.
// It imports nothing from `tools/` and nothing from the rest of mu's core: a
// command knows nothing about tools, and the file commands know nothing about the
// disk — they ask a `FileGate`, which `tools/fileGateway.ts` answers.
//
// `tools/` is the harness-facing half: the one callable this app declares
// (`nu.ts`), the session as a call sees it (`session.ts`), which names may be
// named inside a snippet (`ownership.ts` and the refusal list it reads), who a
// command belongs to, and the bridge (`toolSource.ts`), which implements the
// command API's `CommandSource` and is the only file under `nu` that reads a
// command's schema or a command call's answer. The seam is that one interface, and
// it points one way.
//
// `lib/` is the interpreter: grammar, values, the run, and how a run is drawn.
//
// The host answers which plugin a command belongs to, which is what a command from
// a plugin states as its category. Captured at registration, read per snippet.
export function registerNu(app: PluginApi): void {
  declareOwner(app.commands);

  // The built-ins, made built-ins on purpose. They are not shipped in the library —
  // `commands/environment.ts` starts empty — so this list is the whole policy: these
  // are the Nushell commands this environment runs, in the families Nushell names
  // them by, and `where` exists because it is written here.
  //
  // What is not here is still refused by name: no `http`, no `sys`, no `^program`,
  // no `$env` and no `$nu`. And the file commands are the one thing a snippet does
  // not reach mu through: they run in this process, so a `save` is not a command
  // call and carries no command's validation — which is why `save` keeps Nushell's
  // rule that a file already there is not replaced unless the snippet says
  // `--force`.
  const BUILT_INS: readonly NuCommand[] = [
    ...SHAPING_COMMANDS,
    ...WALK_COMMANDS,
    ...ROW_COMMANDS,
    ...COMBINE_COMMANDS,
    ...STRING_COMMANDS,
    ...TEXT_COMMANDS,
    ...MATH_COMMANDS,
    ...ROW_MATH_COMMANDS,
    ...CONVERSION_COMMANDS,
    ...FORMAT_COMMANDS,
    ...PATH_COMMANDS,
    ...fileCommands(fileGate, MAX_OPEN_BYTES, MAX_LIST_ROWS),
    helpCommand,
    ...COLUMN_COMMANDS,
    ...SET_COMMANDS,
    ...FILTER_COMMANDS,
    ...CORE_COMMANDS,
  ];

  // Only the ones not already there: two built-ins sharing a name is an error
  // worth keeping, so a setup that runs twice must not add them twice.
  const missing = BUILT_INS.filter(
    (command) => !builtInNames().includes(command.name),
  );
  registerCommands(...missing);

  // The one callable this app hands the model. Everything else the app can do is a
  // command its own plugin declares, and this interpreter attaches those commands
  // per snippet, since they come from the session's own list.
  app.agent.tool(nuTool);

  // Its band stands in plates of its own, the way the codemode band and a shell
  // line stand: the snippet asked in, the stages it reached while it ran, and the
  // value that came back — each a card, each drawn as soon as the call carries it.
  app.log.rows({
    key: NU_TOOL,
    owns: isNuCommand,
    frame: "page",
    body: (item) => <NuToolRows item={item} />,
    preview: nuPreviewOf,
  });
}
