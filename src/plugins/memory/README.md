# memory — remembers what the project knows, between sessions

The app keeps two scopes of memory. A project's records belong to the folder and outlive a
conversation. Global records follow you to every folder, and a write must name the global scope.

Seven tools work on the store. `memory-catalog` lists what the store holds, in reading order, with
each record's kind, scope and one-line summary. `memory-search` takes a few words and answers with
names and summaries. `memory-get` brings one record whole, with its links, its labelled facts, and
the session and reason each version was written under. `memory-history` shows the versions and the
reason each change gives. `memory-add`, `memory-update` and `memory-forget` change the store.

A record is its name: one name stands for one record, whoever writes it and in whichever scope, and
links between records name each other. A record also has a kind, tags, labelled facts such as an
address, and a reason for its own write. An update names the version it read, so two writers cannot
silently overwrite each other. Every write leaves a history entry, and a forgotten name keeps its
history: a later record under that name carries on counting from it.

The app puts what it remembers in front of the model on every turn as a bounded index of 3,900
characters, filled by rank. The index routes to a record and is not the record, so the model reads a
record before it acts on one.

`ctrl+shift+u` opens the panel, and the `memory` command opens it from the command list. Type to filter the store.
Delete forgets a record.

Beside the list stands the record. Its versions come first, newest first, each saying what kind of
write it was and why. Under them is the record as it was written at that
version — its text as a page, or the change that made it, line by line. The bar over the page names
the version and offers the two readings to the pointer.

`Tab` moves the keyboard between the band's two lists: the records, and the versions of the record
under the cursor. Whichever list holds the keyboard answers the arrows, PageUp and PageDown, Home and
End, and the page turns with the version cursor because the page stands on the row the cursor stands
on. The band says which half answers by which cursor wears the accent, and the line under the list
prints the word for the half `Tab` reaches. Enter and Delete stay the record's whichever half the
arrows walk.

The store refuses a record that looks like a secret, a token, a key, or an instruction to the
assistant.
