# lenses — draws what a tool printed as rows you can read

A call answers with text, and most of that text already has a shape. Search hits, compiler findings,
the four numbers a test run prints, a table from `ls`, a slice of a file, and the patch a write left
all have one. This plugin reads the shape and draws rows, a grid, a patch, a quote, a picture or a
caption. It prints every line the reading does not reach exactly as printed.

The app's tool rows ask this plugin what a call's answer looks like. The plugin reads the shape of the
answer, and not the name of the tool. That is why pi's `write` and a call the app has never seen,
which puts a file in a `file_text` argument, draw the same way.

The readings that stand in this plugin answer to no one program: a test run in the dialects no plugin
owns (pytest, cargo, go), a name with its verdict, JSON, and a table that printed its own header. Every
other reading is registered by the plugin that owns the program it reads — pi's tools in core (a quoted
slice, a file being written, a patch, a picture, search hits, a file list), a change in `vcs`, a
checker's findings in `code-quality`, a JavaScript test run in `typescript` — and the engine runs them
as one table. A run is one row whoever printed it: the row is built in core and each plugin hands it the
dialects of its own runners, picked by the line only that runner writes. A search's header states the term, the folder,
the number of hits and how many files. A file list's header states the entries, the folders and what
was not shown.

A rule reads a call before it runs, while it runs, and after it answers. A long call shows progress,
and a refused call shows its reason.

The plugin registers no tool and has no panel. It owns the drawing in the log, and it draws a command
that left a seam in the log from that command's own answer.

A plugin adds a reading with `app.lenses.register(...lens)` for one run of a command's printed text, or
`app.lenses.rules(...rule)` for a whole call, and keeps the file in its own `lenses/` folder. The reader
declares the tools it reads and the rank it stands at, and the host refuses a reading that cannot be
drawn: an id taken twice, a reader that answers for everything it is handed, a rule that names no tool,
and a reading with no row of its own to draw it.
