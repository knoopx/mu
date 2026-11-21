# planning — shows the plan's steps in one lane, and times each of them

The `plan` tool writes the plan for the work in hand. It is a core tool, so the model has it on
every request. A plan is one ordered list of steps, and every call sends the whole list.

The log shows the plan as one lane. Each step is a point on a rail, with its words beside it and how
long it ran at the end of the row. The point shows the status: done, current, or not started. The
header says how far the work has got and which step it is on.

The pane above the log shows the same lane, and the `plan` call stands it up. The bar above it says the
plan's age. The pane times every step and keeps those figures moving while the work runs a step,
which a log row cannot do. The pane takes only the height the plan needs.

The answer is the plan read back. It gives the counts and then every step with its status, which
is the list to re-send with one status changed. When a call repeats the list already on screen, the
answer says how long that list has stood unchanged. The app keeps drawing an untouched list as
current, and that is the difference.

A step you mark `in_progress` is announced at the desktop, so a person away from the window sees
which step the work is on.

The same write-down can compact the context. When it moves the work onto a step the plan was not on
before, mu compacts the context at the end of that turn, so the step starts its next request with
room. The compaction costs no model call: mu writes what stands in place of the dropped turns, naming
the step, the plan with each status, the first prompt of the session, and how many entries left. The
turn that started the step stays, so the step keeps the instruction it follows, and an earlier
compaction summary is carried over instead of being dropped twice. The compaction shows in the
conversation tree beside the others.

The `plan-compact` command moves the switch and saves it to
`$XDG_CONFIG_HOME/mu/settings.json`, so the next session starts the same way. The switch starts off,
and `"planCompact": true` in that file turns it on before the first step.

The tool refuses a step with empty content, or a status outside `pending`, `in_progress` and
`completed`, and the answer names the steps. Past 20 steps the row stops drawing them and says so.
