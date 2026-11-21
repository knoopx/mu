# snapcompact — keeps an archived conversation as pages the model can read again

A compaction drops older turns to make room in the context. This plugin keeps those turns instead of
paraphrasing them. It prints the dropped text as dense pages, and a model that reads pictures reads
them back.

The pass runs on your machine. It costs no model call and no usage, and the same text produces the
same pages every time.

The pages travel with the compaction, and every later request carries them. The model can read the
dropped turns again, and it does not work from a summary alone. The compaction row in the
conversation tree says the pages went back, and the note in the log begins with the guide that tells
the model how to read them.

The switch is `"snapcompact": false` in `$XDG_CONFIG_HOME/mu/settings.json`, and the app reads it
when the session starts. The archive stands on when the file says nothing about it. `"snapcompact": { "maxFrames": 32, "shape":
"wide" }` sets the pages beside the switch. The agent cannot move any of it.

The plugin registers no tool and has no panel. It changes what a compaction keeps, and the compaction
row in the log shows it.
