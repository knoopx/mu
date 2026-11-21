# skills — shows the skills this build carries, and flags the stale ones

A skill is a page of instructions for one kind of task. The app puts one line per skill in front of
the model on every turn, capped at 48 lines and 2,000 characters. The model reads a body only when
the task matches.

Six tools work on the shelf. `skills-list` answers with the whole set, including the pages the index
cut short, and it says which pages came with this build and which a conversation wrote.
`skills-search` reads the whole text of every page, which is what an index of one-line summaries
cannot answer. `skills-read` brings one page whole. `skills-graph` shows which pages go
together, and which names lead to a page that is gone. `skills-write` records a procedure that was
expensive to work out, with a reason for keeping it. `skills-forget` drops a written page that is
wrong, stale, or replaced.

Every call draws its own row in the log. The header line names the page or the words the call was
about, and the chips beside it carry the shelf's two counts, the ties a walk of the graph found, or
the version a write left the page at. The body lists the pages a list or a search found, the ties a
walk found, and the page a read, a write or a drop moved; a page this build ships and one a
conversation kept carry different marks. A version is said once per call: the chip carries it for the
one page a read, a write or a drop moved, and a row carries it instead when the call lists several
pages or the store refused the write.

A written page keeps a version, a count of how often it was read, and the reason it was kept. The shelf
also keeps every version a written page went through: each version says what the write did — kept, replaced,
dropped — who spent it, and the reason they gave for it. A dropped page keeps its text there, so a prune is
readable afterwards, and writing the name again brings the page back with its numbering unbroken. A page that
shipped with this build has no versions of its own: the plugin keeps that page true, and the app refuses to
overwrite or delete it, so you write a new name beside it.

`ctrl+shift+k` opens the panel, and the `skills` command opens it from the command list. The panel shows the same list
the model reads. Enter names a skill into the draft, and Delete drops a kept page. The panel shows a
page's relations, and it shows a page that points at a name nobody holds.

The band holds two lists over one page. The pages stand on the left; the page the cursor stands on, and that
page's versions, stand beside them, newest first, each version naming the write, the person or model that
spent it, and how old it is. **Tab** moves the keyboard between the pages and the versions, and the arrows,
PageUp, PageDown, Home and End walk whichever list holds it. The page turns with the version cursor, so a
reader reads the page as that version wrote it, and the line above it says whether the page on screen is the
page as it stands. Over a page this build ships there are no versions, so the band stays one list and Tab
keeps that page's own meaning. The line under the band prints the word for the list Tab reaches: `versions`
under the pages, `pages` under the versions.

The model reads a skill before the task it describes. A conversation writes a page after it proves a
procedure, and not before.
