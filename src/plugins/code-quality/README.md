# code-quality — grades the project for hard-to-follow code, dead code and clones

The plugin reads the project and reports what needs work. `code-complexity` lists the
functions that are hard to follow, worst first. `code-dead-code` lists files, exports,
types, members, and dependencies that nothing uses. `code-duplicates` lists blocks of
copied code and every place each block appears, with the project's duplication
percentage. `code-review` scores what a commit or a range changes — one row per thing it touches, with its risk, how far the change reaches, and whether it is public API. `code-symbol-inspect` shows what one file exports and how many files use
each export. `code-symbol-references` lists who uses a symbol and what the symbol uses.

Every row has a path, a symbol, a line, a verdict, and a severity. Every call is
bounded, and the answer states how many rows were left out, so you can ask for more on
purpose.

A checker's findings draw in the log as findings: a path, a line, the rule it broke and the
sentence the checker wrote, with the counts riding the header of the call that produced them.

Ask in plain words: "what is the worst code here", "is this export used anywhere", "how
much of this is duplicated". Read a file's surface
and a symbol's references before changing code you did not write. Set `limit` and
`sort` before reading a large project.

Nothing edits, deletes, or fixes. An "unused" result is a static reading of the code,
so check it before deleting, and run the call again after deleting. A call that cannot
run returns one sentence, for example "the project analyser is not installed or not on
PATH".
