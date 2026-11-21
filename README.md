# mu

mu is a harness I built for myself to fulfill my personal use cases, ranging from coding, research, data exploration, personal assistance, bookkeeping, etc, after 3 years of building agentic systems at several companies. It is my daily main harness, still experimental and in constant evolution. It is designed to be minimal, efficient and simple, and it focuses on self-hosted inference. It is fast because there is nothing to wait for. The model runs on your own machine, the window answers as you type, and the keyboard reaches everything. It grabs the best ideas I found and personally evaluated from other popular harnesses. It is built on gpuix and on top of pi, but it tries to be a feature rich GUI version of the pi-coding-agent TUI instead of another multiplexer or multi-workspace shell. mu is now a one-tool harness: `nu`, a sandboxed nu-shell execution environment, is the only tool the model is ever handed, and the harness is extended by nu commands — every capability mu offers is a command the model reaches through one `nu` snippet, declared by a plugin or written into the core.

mu is engineered for an agentic closed feedback loop and human supervision, inspired by many of the ideas of Bret Victor "Inventing on Principle", where humans and agents interact together in an interactive visual canvas, where discovery and learning principles are kept as part of software engineering at a time when we have lost touch with what we build, and see the result only after it is finished.

## nu

`nu` is the one tool mu hands the model: the only callable the app declares, and the only name a snippet can reach. It emulates a command sandboxed nu-shell execution environment — one Nushell pipeline in, its last value out. mu's own built-ins are the Nushell families written for this environment: the filters and the strings, the math and the formats, the viewer and the files. Everything else the harness can do is a command a plugin declares — its own parameters, its own words, its own run — and each is callable through the same interpreter behind its own name. The harness is extended by nu commands, not by tools: a plugin registers what it brings, `nu` runs it, and the model reaches it by naming it in a snippet. What is not a command here is refused, and the refusal lists the set: `http`, `sys`, `ps`, `\$env` and `\$nu` are refused by name, and a name the environment does not know is refused too. A caret starts a program the way Nushell does it — `^bun run typecheck` — and the person is asked before any program starts. `help commands` answers the set as a value, and `help <name>` answers one command: its line, its family, its plugin's advice and the words it takes.

## artifacts

artifacts keeps what the session made, above the conversation. A deliverable is an artifact: a document, a diagram, a chart, a table a query returned, a map, a board of cards, a week of events, the programs a run started. The strip names the kinds the calls made, and the chosen one draws its preview with the figures of its own state — counts, a range, a word for what it is, the file or path it came from — and the calls that stand behind it. An artifact is read out of the conversation log the same way a lens reads an answer, so nothing is kept twice: a session opened again shows the same artifacts, at the state its last call left them, newest answer whole and never merged with an older one. A command that changes a deliverable asks what the log says it is, patches that, and answers with the whole new state, so the command has no copy of its own to fall out of date.

## lenses

lenses reads shape of an answer and draws rows, grid, patch, quote, picture or caption. Search hits, compiler findings, a test tally, a file listing and a slice of a file all have a shape. Lines reading does not reach print exactly as program wrote them. Reading changes what you see and never what agent reads, because agent gets program's own text.

![Program output drawn by shape: findings, a test tally, search hits, and a file list](docs/screens/command-lenses.png)

## patch

Call that changed file draws its patch, with file name and lines around change.

![A file the agent changed, with removed and added lines tinted](docs/screens/patches.png)

## markdown

markdown keeps one document. It is drawn as page: headings, lists, tables, code, rules and links, at reading width, centred, with line count and word count above it. Link in document opens on desktop. Edit needs its text in exactly one place, so text that stands twice is refused with count and nothing moves.

![A markdown file drawn as a document](docs/screens/documents.png)

![The document on the pane above the conversation](docs/screens/markdown-pane.png)

## figures

figures plots numbers as chart: bars across category axis, or line with markers, with one or several series. Answer states points plotted, axis span, range, total, mean and peak, and lists points as numbers, so agent can check plot it cannot see. Figures pane draws same plot above conversation.

![Chart with its unit and range on header line](docs/screens/charts.png)

![The plot on the pane above the conversation](docs/screens/figures-pane.png)

## duckdb

duckdb runs one SQL statement and answers with rows. Database belongs to the pane. It starts empty, calls create its tables, and same database answers later calls. SQL runs as written, with no query builder and no table loader. Statements separated by semicolon run in order. Answer states rows counted and rows handed back. Pane holds answer to one statement, including engine sentence about statement it refused.

![Query with rows counted, rows handed back, and grid](docs/screens/queries.png)

![The table a run made, on the pane above the conversation](docs/screens/database-pane.png)

## symbols

symbols finds every definition in project and everywhere it is used. Outline lists definitions one file holds, with kind, name, line, what encloses it and first line of declaration. Find finds file that declares name and ranks results by how many other files reach definition. References lists every file that uses name and says what each use is: call, type, write, member access or import. Dependencies say what reaches file and what file reaches, give how many arrive and how many leave, mark each link that only carries types, and name the import cycle when the file sits in one.

![The symbol list: kind, file, declaration, and how many files reach it](docs/screens/symbols.png)

## refactor

refactor rewrites project code, and writes the files. Rename renames one definition everywhere project spells it: definition itself, calls, reads, writes, type positions, and name an `import { name }` or `export { name } from` line brings in. Name file keeps to itself is renamed inside that file, definition nested in another only inside that definition, and file declaring name itself is left alone and named. Extract lifts one definition into file of its own: statement is cut out, written with `export` in front, old file gets import back when it still uses name, every file importing name from old path is repointed, and imports definition reads come along by path rebased for new folder. Drop-imports takes import bindings no part of their own file spells again, cutting names out of list or line whole; bare side-effect import is never touched. Fix-imports points relative paths at file that carries name they ask for, after files moved, and leaves path that fits two files for a person to settle. Nothing is written unless changed text parses as cleanly as text it came from, and every spelling held back is listed with its reason.

## code quality

code quality reads project and reports what needs work. It lists functions that are hard to follow, worst first; files, exports, types, members and dependencies nothing uses; and blocks of copied code with every place each block appears, with project duplication percentage. Review scores what change moves: risk, reach, public code and what moved. Row carries path, symbol, line, verdict and severity, and answer states rows left out.

![Reports: hotspots with scores, and duplicated blocks](docs/screens/code-quality.png)

## typescript

typescript formats files you write and checks project types. Every file conversation writes or edits is watched, project formatter settings are used, and findings are reported under call that made change. Both checks stand off until you switch them on, and the core plugin's page names the switches and the commands that move them. Formatter complaint never fails write, because write happened and file is complete. Call that ran type check is not re-checked, because its answer already stands as findings.

![A write the checker read back: the finding stands under the patch it describes](docs/screens/typescript.png)

## vcs

vcs reads repository window is open in and makes writes you ask for. It lists changes with change ids, commit hashes, authors, dates, descriptions, bookmarks and tags; shows patch for one file or all files between two revisions; lists files with unresolved conflicts; and lists what was done to repository and when. Graph beside row shows lanes branch, merge and plain stack stand in, and named branches ride row as chips. Row writes are new, edit, squash, revert and drop, and history offers restore, undo and redo where allowed.

![The change stack: graph, bookmarks, files, and patch of selected file](docs/screens/changes.png)

## github

github reads repository that is not window folder: description, stars, forks, language, licence, visibility, open issues, size, last push and default branch; folders; one file at branch, tag or commit; pull request with state and changed files; issue and its comments; release notes; commit with files it moved; profile; and search over repositories, code, issues, commits and users. Nothing writes: no comment, no merge, no close, no push. It asks as the account already signed in, and reads no credential from environment.

![Repository, pull request, and a file read from a repository](docs/screens/github.png)

## web fetch

web fetch reads page and returns its text. Page is read as browser sees it, so page that builds its own content still comes through, and images come back as their alt text. Line above text states URL, length in characters and lines, whether text was cut short, and whether text is reading stored earlier same day. One page per call.

![A web page drawn with its URL and counts above it](docs/screens/web.png)

## web search

web search answers ranked titles, URLs and snippets. News search answers headlines, outlet that published each, its age and link. Every link goes straight to page it points at, with no ads and no sponsored results.

![What the web says about a subject, with the outlet and the age of each result](docs/screens/web-search.png)

## browser

browser reads and drives browser that is really open on this machine: its windows, tabs and saved pages. Saved and visited pages are read while browser is closed. One id names a tab, and every other read takes that id.

![The tabs of the browser that is open, with the window each one stands in](docs/screens/browser.png)

## package registry

package registry reads npm and PyPI for licence and dependencies. Search returns ranked names with latest version, publish date, publisher and description. One package returns latest version, licence, runtime dependencies, versions and downloads.

![A package search ranked, and one package's record: version, releases, downloads, size](docs/screens/packages.png)

## huggingface

huggingface compares models by licence, downloads, size and task. Search returns repo id, downloads, likes, task, weight format and upload date, in order you asked for: downloads, likes, trending, created or modified. One repo returns task, licence, parameter count, size of weights, every quantisation with its size, files in repo, context length, base model, datasets, papers, and whether repo is gated.

![Models by licence, downloads and task, and one model in full](docs/screens/huggingface.png)

## guardrails

guardrails stops call before it runs, by rules you arm. Rule says what to look for in call, and matching call does not run. App applies rules to its own calls and to Pi SDK calls. When app cannot read rule in time, it lets call through and does not block on guess. Rules, their test cases, your switches and whole history of both live with mu and never in project. Rule belongs to domain, and only keystroke at window arms or removes one. Agent a rule stopped may ask for it to stand down, and you choose how long: one call, this session, or permanently. Refused call keeps row, and block under it names rule, domain and rule message, and the way to ask.

![A stopped command, with the rule name and message under it](docs/screens/guardrails.png)

## compaction

compaction drops older turns to make room in context. Those turns are kept instead of paraphrased: dropped text becomes dense pages, and go back into context on every later request behind guide that says how to read them, with oldest and newest turns as text and middle as pages of same text printed small. Row says pages kept and characters they carry. Model that reads no pictures gets archive as text, and history survives either way. One switch in mu settings decides whether it runs, and agent cannot change it. Pass runs on your machine, costs no model call, and same text produces same pages.

![A compacted span kept as pages, with what each carries](docs/screens/compaction.png)

## question

question asks person at window one or more questions with choices, and waits for answer. Question box covers composer while open. Each question shows its own words, context that makes it answerable, and options with short line each. You pick option, type answer of your own, or attach context. Recommended option stands first and says so. Answer repeats options with their lines, so they can be answered from later, after cancel or close.

![A question over the input box, with its options listed](docs/screens/questions.png)

## memory

memory keeps records in two scopes. Project records belong to folder and outlive conversation. Global records follow you to every folder, and write must name global scope. Store lists what it holds with kind, scope and one-line summary, answers words with matching records, brings one record whole with links, labelled facts, and who wrote each version and why. Update names version it read, so two writers cannot overwrite each other in silence. Mark that says you stood behind record yourself cannot be set by tool. Page of instructions for one kind of task is a record of kind skill: one line per page stands in front of model on every turn, and model reads body only when task matches. Page build ships arrives with that build, and conversation cannot overwrite or remove it.

![What the project remembers, and records nobody has confirmed](docs/screens/memories.png)

## shell

shell runs command lines and streams each answer into the conversation log. Same chord opens band and closes it, and Enter closes it too: the line runs, the draft is back, and the chord opens band again for the next one. Type line, Enter runs it in folder of window, and a row joins the log the moment the line starts: it grows with the output as the command writes it, then closes with its exit code, where it can be read back later. Output is read as words, so colour and cursor moves a program wrote never reach the log. `esc` on draft stops what the window is running — line or agent's turn — while `esc` under standing band is that band's way back, so line stops one press later; row of running line carries no control of its own. Band lists lines this folder ran, newest first, with age of each: line being typed stands top with `run` chip on it, and Enter runs row cursor stands on, so two keys up runs older one instead. Nothing is drawn in screen of its own: log holds answer, band holds lines. Band answers `delete` on row cursor stands on, and prints `drop` chip on its hint row. Band takes that line out of its list and names the line that went. Line folder never ran stays, and band says so.

![The shell band over the log: the line about to run, the lines this folder ran, and the answer one left in the log](docs/screens/shell.png)

## projects

projects lists folders this app has worked in, each with name, where it is, and when it was last used. Pick opens new window at that folder. New window is complete: its own conversation, pane, database and memory, and nothing is shared between windows.

![Folders this app has worked in, with when each was used](docs/screens/projects.png)

## plugins

plugins lists what build is made of and what each part brings. Switch takes part out from next start, and part that is out is never read: its commands, its panels and its dependencies cost nothing. App itself is only part that always stays in, and agent cannot arm or remove part.

![Parts of this build with what each registered, and a switch to turn one off](docs/screens/plugins.png)

Parts are not only the ones written into build. A folder holding plugin.json and a module is taken as part, from settings folder at ~/.config/mu/plugins and from folder project carries at .mu/plugins, where project copy answers before settings copy. Such part is listed, switched and read same way, and it reaches app through same api as any other. Folder that states too little is left out and named by status line rather than stopping start. [The folder contract](docs/plugins.md) states what plugin.json says and what module answers with.

## theming

theming is picked in its panel and saved: the scheme and the accent. Every surface reads same theme, so panel, pane and conversation agree. Accent colours running mark, links, chips, selected row, and current step in plan.

![A scheme picked, and the whole window drawn in it](docs/screens/themes.png)

![Accent list over a window painted with the accent](docs/screens/accents.png)

## banner

banner is the screen before you type. It draws the folder and its language, the commands this project offers, the activity of its repository across weeks, and its recent changes with their bookmarks. Which blocks stand, and in what order, comes from settings for that folder first, then from settings for mu. With no list set, no block is drawn, and a name with no block behind it says which name it could not find.

![The screen before typing: folder, language, commands, activity and changes](docs/screens/banner.png)

## conversation tree

conversation tree lists messages you sent and points where run branches, and marks the point conversation stands on. Pick puts conversation back at that point.

![The tree of the conversation, with the current point marked](docs/screens/sessions.png)

## files

files lists project files, one row per file, with its place beside it. The file under the cursor is read and drawn beside the list, one line per row, numbered.

![The file list with its keys under it, and the selected file's lines beside it](docs/screens/panels.png)
