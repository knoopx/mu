# refactor — renames, extracts and repairs imports across the whole project

The plugin rewrites the project's source rather than only reading it. Four tools,
one grammar family (.ts, .tsx, .js): `refactor-rename` renames one definition
everywhere the project spells it — the definition itself, calls, reads, writes,
type positions, and the name an `import { name }` or `export { name } from` line
brings in. `refactor-extract` lifts one definition into a file of its own: the
statement is cut out of the old file and written into the new one with `export`
in front of it, the old file gets an import back when it still uses the name,
every file that imported the name from the old path is repointed at the new one,
and the imports the definition reads come along, by a path rebased for the new
file's folder. `refactor-drop-imports` takes the import bindings no part of their
own file spells again — a name out of a list, or the whole line when all of them
go. `refactor-fix-imports` points relative import paths at the file that carries
the name they ask for, after files moved by hand.

The read looks at code, not text, so a comment or a string holding the name is
not a spelling of it, and an object key, a `.name` member access or a JSX
attribute is a different name from a variable of the same letters. A name a file
keeps to itself is renamed inside that file, and a definition nested inside
another definition only inside that one, so an unrelated local of the same name
is never touched. A file that declares the name itself is left alone, and so is
an import that reaches a different module declaring the same name. A shorthand
`{ name }`, which names a property and a local at once, is never rewritten. Every
spelling that was held back is named in the answer with the reason.

Nothing is written until the changed text parses as cleanly as the text it came
from, so a rewrite that would break a file is reported instead of left broken.
`preview` answers the whole plan — files, spellings, what would be carried and
what would be held — and writes nothing. Files the plugin rewrote go through the
app's auto-format and auto-lint like any other write.

The read is static. It does not type-check, so a member rename rewrites every
`.name`, `name:` and `name()` spelling in the files it read, and only `members`
asks for that reach. It does not follow a re-export chain, a namespace import,
`export * from`, a name built at runtime, or a string that names a symbol; those
are named in the answer rather than guessed at. A file in a language the plugin
does not rewrite is listed, not touched.
