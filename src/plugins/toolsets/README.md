# toolsets — lists the app's tools by group, for the model to reach

`toolset-list` answers with the groups of tools this app has. Each group says what it is for, how many
tools it holds, and whether the model can see them yet.

The app keeps a group's tools out of the request, so a long tool list stays off the requests that do
not need it.

Some tools are always available: `plan`, `ask-user`, `toolset-list` and the six skills calls.

The list states the size of each group, which is what declaring it costs. A wide group is a decision,
and a small one is nearly free.

Nothing opens a group in the middle of a conversation: the model reaches a group's tools through a
codemode script.

The app registers `toolset-list` through its extension path, because that is the only place that
exposes the set declared for the session.
