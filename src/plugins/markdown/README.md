# markdown — shows the document the agent writes, as a rendered page

The plugin keeps one markdown document and shows it on the Markdown pane as a page: headings,
lists, tables, fenced code, rules and links, at a reading width, centred, scrolling in the pane.
`markdown-write` or `markdown-edit` stands the pane up. A link in the document opens on the desktop.

The bar over the page carries its line and word counts. The page is the only thing the pane shows:
the markup stands on the calls that wrote it, and in the file once the document is written out.

`markdown-write` takes the whole document and replaces what the pane shows. `markdown-edit` takes
`changes: [{find, replace}]`, matched exactly, in the order given, each against the text the one
before it left.

A `find` has to stand in exactly one place. The tool refuses a text it finds nowhere as
`not found in the document`, and refuses a text it finds three times with the count, so nothing
moves. The count is the useful answer, so make the next `find` longer by taking the line around it.
There is no `all` flag, no line numbers and no search pattern.

Each call's row states what the move measured, for example `12 lines · 21 words`. An edit draws one
row per change: the text, what went in, and for a refused change the reason and the count.

The document is not a file. It has no name, no path and no saved state, and the plugin reads no disk
and writes no disk. When a document belongs in the repository, the file tools write it out under a
path the transcript shows, and the pane keeps showing it either way.

A refusal moves nothing. A write past the size ceiling, and an edit whose every change is refused,
leave the page exactly as it was, with the reason in the call's row. A new conversation starts with
no document, because the words on the page belong to the conversation that wrote them.

The pane renders. It has no text field, no source view, no load, no save and no path, and it draws a
fenced code block as code. `web-fetch` draws a page it downloaded, and this plugin shows the document the agent
writes.
