# vcs — reads the repository's changes, and makes the writes you ask for

The plugin reads the repository the window is open in, and makes the changes you ask
for. `vcs-log` lists commits with their change ids, commit hashes, authors, dates,
descriptions, bookmarks, and tags. `vcs-file-diff` shows the patch for one file, or for
all files, between two revisions. `vcs-file-history` lists the revisions that changed a
file, and `vcs-file-history-show` shows a file as it was at one of them.
`vcs-conflicts` lists the revisions and files with unresolved conflicts. `vcs-oplog`
lists what was done to the repository and when.

Each read returns the ids the repository resolved, so the ids in a result are the ones
to pass to the next call. You name a revision by change id, commit hash, bookmark,
or a revision expression such as `@`, `@-`, or `ancestors(@, 10)`.

`vcs-describe` sets a revision's description. `vcs-new` opens an empty change carrying
the description you give it and moves the working copy onto it, so the work that follows lands
on that change; when the working copy is already an open empty change, that change takes the
description instead of a second empty change being opened above it. `vcs-squash` folds one revision into
another: the changes move, the folded revision is abandoned, and the merged revision
takes the description you give it. The revision that receives the changes keeps its
change id, and a bookmark standing on it stays there. `vcs-file-split` splits a revision into
two commits by file. `vcs-hunk-split` splits a revision into two commits by hunks
inside one file, and `vcs-hunk-list` returns the hunk ids it needs. These writes run
only when you ask for them. Undo a change by editing the files, and do not use a write
tool for that purpose.

The change stack panel (`ctrl+k`) shows the changes, the files of the selected change,
and the patch, and draws the stack as a graph with one dot per change and one lane per
branch. A description longer than the row is cut, and the change your cursor stands on
scrolls to show its end. The operation history panel (`ctrl+o`) shows each operation and can restore
(`r`), undo (`u`), and redo (`U`). In the stack panel, `d` describes, `s` splits the
file under the cursor, `h` splits hunks, and squash, revert, drop, bookmark, and push
also run there. Pressing `s` on a whole change sends an instruction to the agent, which
then does the split with its tools. One query is active in the panel at a time;
`ctrl+/` goes down to the query list — six named queries, and you can type any other
query — with the stack held underneath, so `escape` walks back up to it. `b` goes down to
the branches the repository has, and a name you type that no branch has is the branch to
write on the change your cursor stands on. The line under the panel shows the active
query.

Two blocks can appear on the start screen. `activity` shows a heatmap of the
repository's history, one column per week. `changes` shows recent changes with their
bookmarks and age, and selecting one sends a question to the agent. The `banners` list
in mu's settings decides whether they appear, how often, and with what options.

The log draws a change the way this plugin reads it. A patch, a file's added and removed counts,
and a list of commits arrive as rows, bars and figures on the call that produced them, so a
command's answer reads like the change stack rather than a wall of text.

Ask in plain words: "what is staged", "what did this change touch", "is anything
conflicted", "who wrote this file last", "split the test files into their own change".
The tool names are used by guardrail rules, so they do not change. Restoring an
operation needs an explicit request; the history only reports. A folder that is not a
repository, and a query that matches nothing, are each reported as such.
