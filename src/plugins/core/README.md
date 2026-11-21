# core — draws the log, the composer and every picker the app has

This plugin is the app itself. It draws the conversation log, the composer under it, the pane
above it, and every picker the app has. It registers no agent tool.

The log is one column of rows: your messages, the agent's replies, and one row for each call. A
call's row carries its header figures and its answer, and a row that answers a click says so. pi's own calls
arrive with their shapes, because core registers the readings of them: a quoted slice of a file, a
file being written, a patch, a picture, a search's hits and a file listing each draw as rows and
figures. The
bar under the log prints the run's figures: the folder, its saved place, turns, tokens, elapsed
time, and a live rate while a turn is in flight. A meter on the input box shows how full the
model's context is.

The composer takes the draft and its attachments, completes a path as you type, and has two sends.
`enter` sends now, and `ctrl+enter` queues the draft to run after the current turn. `ctrl+c` clears
the draft, and `ctrl+v` pastes.

The pickers are opened by chords. `ctrl+shift+p` is the command list, `ctrl+l` the models, `ctrl+t`
the thinking level, `ctrl+p` the files, `ctrl+h` past conversations, `ctrl+r` your own past
messages, `ctrl+shift+t` the conversation tree, `ctrl+shift+a` the plugins, `ctrl+shift+j` the
projects, `ctrl+,` the theme and `ctrl+shift+,` the accent colour. Each panel prints its own keys in
the bar under it, and a key a panel does not print is a key it does not take. The same panels are reached by name in the command list.

The pane above the log has the app's frame: the tabs, the split you drag, and the full width. A
plugin brings the content, and the app owns the box. `ctrl+shift+w` puts the pane away,
`ctrl+shift+←/→` walks the tabs, and `ctrl+shift+↑/↓` moves the split.

The banner can stand in front of the log. Its blocks come from
`$XDG_CONFIG_HOME/mu/settings.json`. With no `banners` list set, no block is drawn. A list that names a block no loaded plugin declares says which name it could not find.

Themes and the accent are chosen in their panels, and the choice is saved. Every surface reads the
same theme, so a picker, a pane and the log agree.

Two switches decide whether a write starts a check. A plugin registers a formatter and a linter, and
core chooses which of them run. The `auto-format` command moves the formatter's switch, and the
`auto-lint` command moves the checker's. Each command says what it moved and saves the value to
`$XDG_CONFIG_HOME/mu/settings.json`. A start reads that file, so a switch stays where you left it. A settings file that names no switch starts no
check, and `"autoFormat": true` or `"autoLint": true` turns one on before the first write.
