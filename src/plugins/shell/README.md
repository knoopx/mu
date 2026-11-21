# shell — runs command lines and puts each answer in the log

`ctrl+shift+enter` opens the shell band, and the same chord closes it. Type a line, press Enter, and it
runs in the window's folder, and the band closes with it: the draft composer is back where the band stood,
so the answer is read in the log and not under a band. The chord opens the band again, and the lines this
folder ran are still listed there to run again. The run is a row of the conversation log from the moment it
starts, the same row the agent's `bash` calls get, so the run is part of the conversation and can be read
back from it later.

Nothing is drawn in a screen of its own. The log holds the run; the band holds the lines.

## the answer arrives while the line runs

The row opens at once, holding the line and standing `Running`, and grows with the output the command
writes: a suite that takes a minute is read while it runs rather than after it. What the program wrote in
colour, or with cursor moves, is read as words — no terminal sequence reaches the log, however the output
happened to be cut into pieces. When the line ends, the row holds the answer and the code it came back
with; the words the row kept while the line ran give way to that answer, so the log and the session hold
the same text. Several lines can run at once, and each keeps its own row.

## stopping a line

One press stops what the window is running, and it is `esc`: the agent's turn, or a line still writing
into the log. It answers the plain draft. While a band stands the same `esc` is that band's way back —
the band says so on its own hint row — and the press that leaves the draft standing is the one that stops
the line, one press later. The row of a running line holds no control of its own — it says that the line
runs, and stops there. The stopped row keeps the output it had written and says the line stopped before it
ended. A line killed from outside mu reads the same way, and holds no exit code.

## the lines the band holds

The band lists the command lines this folder has run, newest first, each with its age. While you type,
the line you are typing stands at the top of the list with a `run` chip beside it, and Enter runs the row
the cursor stands on — so the line you just typed is what runs, and `up` twice before Enter runs an older
one instead. The lines are kept per folder in `~/.local/state/mu/shell.json`, capped at 120 and one entry
per line. The store keeps only the line and when it ran; the answer and its exit code live in the log.

`delete` answers the row the cursor stands on, and the band prints a `drop` chip for it. The band takes
that line out of the list and out of the file, and prints which line went. A line you never ran stays,
and the band says the folder never ran it. The run that line gave keeps its place in the log either way.

Escape, or the chord again, closes the band — running line or not — and the draft is back. What already ran
keeps its place in the log either way. There is no shell session between lines: each one starts in the window's folder with the
app's own environment, the way the agent's own `bash` calls do, so `cd` does not carry to the next line.
