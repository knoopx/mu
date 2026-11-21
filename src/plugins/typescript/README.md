# typescript — formats the files you write and checks the project's types

mu reads a TypeScript project and runs two checks on the files you write. The plugin watches every
file the conversation writes and edits. Two switches decide whether those checks run, and the core
plugin's page names them.

## Formats the files you write

The plugin runs Prettier on the files a write or an edit touched. It covers the JavaScript and TypeScript module forms, JSON, CSS and its preprocessors, HTML, Markdown, MDX, YAML, GraphQL, Vue and Handlebars, and it uses the project's own Prettier settings. The file on disk is the effect. The plugin says nothing when the format succeeds. A formatter's complaint never fails your write, because the write happened and the file is complete.

## Checks the project's types

The plugin runs the project's type check on each TypeScript, TSX, JavaScript or JSX file a call wrote or edited, in a folder that has a `tsconfig.json`. One file starts one check, and that file is the only source the command line names, so the answer is about the file the conversation just changed. The plugin first asks the checker to resolve the project's `tsconfig.json`, and reuses what it answers: the settings the checker settled on, every `extends` layer merged, go onto the command line, and the declaration files that config names ride along, so a module a `.d.ts` file declares stays a found one. The file is then read under the project's own `strict`, `jsx`, `moduleResolution` and `target`. A leaf file answers in under a second, and a file that imports half the app answers in a few seconds, where a whole-project run costs the same amount every time.

A checker needs the whole program to resolve what a file imports, so the run reads the files the touched file reaches and keeps the findings written in the touched file. A finding in another file belongs to that other file's check, and mu leaves it out: a card under a patch that applied, naming a file the call never touched, sends the conversation chasing a break it did not cause. `compilerOptions.paths` is the one setting no command line can carry, so the check reads that map from the same resolved config and does not report a module the map answers as a missing one; a module nobody answers is still reported, in the checker's words.

When the checker reports findings about the file you just wrote, mu adds those lines to the write's answer and to the call's details, so you read the regression in the same turn that caused it, and the log stands each one on a card of its own under the patch it describes: the line the checker named, a wave under the word it named, and its sentence under that. The header beside the file says how many findings the check drew. The write stays a write that wrote its file — a checker's finding is a fact about the file, and a card turned red around a patch that applied says the patch did not apply. A clean check says nothing. A folder with no `tsconfig.json`, a project with no type checker, and a check that runs out of its time also say nothing. The checker gave no verdict, and mu does not report its own silence as one.

## Uses the tools the project installed

The plugin runs the formatter and the checker from the project's own install when the project has them. It asks the runtime only when the project does not. The lockfiles say which runtime the folder stands on: a bun lockfile, or a bun configuration file, makes it a bun folder and the plugin reaches for `bunx`; any other lockfile, or none, makes it a node folder and the plugin reaches for `npx`. A folder carrying both is a bun folder. The plugin speaks to the same runtime for the commands below. A project that installed no type checker and has no runtime on your path gets no check.

The checks run between the tool and the conversation, so they are bounded. One file's format takes at most five seconds, and the whole format step takes ten. The config read takes at most five seconds, one file's type check at most twenty-five, and the whole check step forty. A check that runs out of its time is dropped. A call that failed wrote no file, so it starts no check. A turn you stopped starts no check.

## Runs the project's scripts from the palette

The palette gains one command for each entry of the project's `package.json`, each under one `nodejs:` namespace: `nodejs:dev`, `nodejs:typecheck`, `nodejs:format:check`. The prefix says where the command came from, and the lockfiles say what runs it, so a bun folder and a node folder list their scripts the same way. Picking one runs that runtime's line for the script — `bun run dev`, or `npm run dev` — in the window's folder. The log draws the run, and the model reads what the program printed on its next turn. A folder with no `package.json`, one whose file cannot be read, and one with no scripts add no commands. A script whose name does not start with a letter or a digit gets no command, and the list stops at the first scripts the file names.

## Reads a JavaScript test run in the log

The plugin reads a test run that `bun test`, `jest` or `vitest` printed. The header carries the runner's own figures: how many tests ran, how many failed, how many files, how long it took, and how many tests the runner skipped. The card under it lists the files in the order the run printed them, the test names the runner printed, and the failure text under the name that broke. A run whose summary was cut away opens the names that survived and states no figures, because a sum of the lines a cut left behind describes the cut. pytest, cargo and go runs are read by the `lenses` plugin, and every run is drawn by one row.

## Adds nothing when nothing applies

The plugin registers no tool, no panel, no pane and no keybinding. A hook is not something the model calls. A tool the model has to remember to run is the thing these two checks replace.

The checks follow pi's two file writers and nothing else. A `bash` call that ran the type check is not re-checked, and the log already draws its answer as findings. The checks run in the folder the window stands in, which is the folder the conversation's shell and file tools work in. The plugin runs the project's formatter settings, so the project's configuration decides how a file comes out.
