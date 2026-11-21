# symbols — finds every definition in the project and everywhere it is used

The plugin reads the project's code and answers four questions. `symbols-outline` lists
the definitions one file holds, with the kind, name, line, what encloses it, and the first
line of the declaration. `symbols-find` finds the file that declares a name, and ranks the
results by how many other files reach the definition. `symbols-references` lists every file
that uses a name and says what each use is: a call, a type, a write, a member access, or an
import. `symbols-dependencies` answers what reaches a file and what the file reaches, gives
the fan-in and fan-out counts, and marks each link that only carries types. `ctrl+shift+s`, or
the `symbols` command, opens the same search as a panel you can jump from.

The read looks at code, not at text, so a comment that contains a name is not a use, and an
outline counts declarations. When several definitions share a name, the answer says the name
is shared, and you narrow it with `file`. Line numbers are 1-based, so you can pass them to
`read`.

Reads are bounded, and the answer states what was left out: an index has a file limit, a
file has a definition limit, and every tool has a row limit. A dependency answer states how
many rows it left out, so a file missing from the rows is past the limit and the fan-in and
fan-out counts are still the whole graph. The panel and the tools answer from one read, so a
figure on a panel row is the figure the tool prints.

The read is static. It misses a re-export, a dynamic import, a registry keyed by a string,
and a call built at runtime, so an empty result is not proof that a name is unused. It does
not type-check, and it does not resolve overloads, generics, or inheritance: a type-only
link is one written as a type import in the source. It reads the languages the app supports,
and a file in a language it cannot read says so.
