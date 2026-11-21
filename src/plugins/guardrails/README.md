# guardrails — stops a tool call before it runs, by the rules you arm

A rule says what to look for in a call, and a matching call does not run. The app applies this to its
own tools and to pi's, `bash` included. When the app cannot read a rule in time, it lets the call
through and does not block on a guess.

Rules, their test cases, your switches and the whole history of both live in **one store**:
`$XDG_STATE_HOME/mu/guardrails.db`, default `~/.local/state/mu/guardrails.db`. That one path is the
whole answer: the plugin reads no variable of its own to find its store, and a caller that wants another file
hands its own path to the opener. Nothing about them lives in a project's tree, and the plugin keeps
no other file.

A domain is a policy intent: `packages`, `permissions`, `processes`, `filesystem`,
`version-control`, `built-in-tools`, `environment`, `search-flags`, and one domain per language whose
rules read source. A rule belongs to a domain, and its test cases belong to the same one.

`ctrl+shift+g` opens the panel, and the `guardrails` command opens it from the command list. **Enter** arms or disarms
the row the cursor stands on. **Tab** steps down a level and lists the rules of the domain: each rule
is armed on its own, and **Delete** takes one rule out. Backspace goes back.

At the rules level the band holds two lists. The rules stand on the left; the rule the cursor stands on, and
that rule's revisions, stand beside it, newest first, each revision naming the write — added, changed, removed
— the person or model that spent it, and the reason given for it. **Tab** moves the keyboard between the rules
and the revisions, and the arrows, PageUp, PageDown, Home and End walk whichever list holds it. The rule beside
the revisions is the rule as that revision wrote it — its query, its capture, its filters, its message — and
the line above the rule says whether the rule on screen is the rule as it stands, and what the version under it
would cost to put back. The line under the band prints the word for the list Tab reaches: `revisions` under the
rules, `rules` under the revisions. Every rule has at least one revision, because the store writes one per
change, so the second list is always there to walk. No switch moves by itself: only a keystroke at the
window arms, disarms or removes a row. An agent a rule stopped may **ask** for it to stand down, and the
ask is a question, never a write.

`guardrails-permit` is how the agent asks. It names the rule a block reason printed, or a whole intent, and
says why the stopped call has to run. The composer holds the question the way it holds an ask-user
question: the rule, its own correction, the agent's reason, and three ways to stand it down. **The person
chooses how long**, and the choice is what the agent reads back.

- **This time** — the next call that matches the rule goes through, and the permit is spent. Every call after
  it is stopped again, and nothing is written.
- **This session** — the rule stands down until the session ends, and a new session brings it back. Nothing is
  written; the panel shows the row unarmed, counts it in its status line, and **Enter** puts it back.
- **Permanently** — the switch goes off in the store, the same row the panel's **Enter** writes, and the reason
  the person accepted lands in the rule's history as a disarm.

Closing the question, or answering it in words instead of choosing, stands nothing down: the rule stays
armed, and the agent is told to write the stopped call in its reply instead of asking twice. A rule that
already stands down, or one whose permit no call has spent yet, is answered without bothering anyone. A
permit the person granted for one call is not a switch: the panel row stays armed until a call spends it.

A switch lands at once: the panel, the engine and the next call read the same row. A disarmed domain keeps
its matches in the log, so the panel shows what would have blocked, and a removed rule stays in the history
with the reason it went.

A refused call keeps its row, and the block under it names the reason, the rule, its domain and the
rule's own message. The model reads the correction, and the app never acts on it.

The policy tools read and write the rules. `guardrails-list` lists it, grouped by domain: every domain and its
size, one domain's rules in the order the block messages are chosen, or one rule whole with its query, its
capture, its filters, its version, and the cases that pin it. `guardrails-rule-update` writes one rule.
It needs a `reason`, which becomes the revision row's reason, and an `expected_version` read from
`guardrails-list`, so an edit to a rule that changed since it was read is refused instead of
overwritten; a new rule may say where in its domain it sits, because a blocked call carries the
earliest match. It refuses a rule that could never fire: no message, a filter that is not a regular
expression, a grammar with no parser, a `capture` the query never captures. A rule write lands in the
engine the same moment it lands in the store.

The other three work on the cases and the evidence. `guardrails-test` runs cases and reports PASS or FAIL for each one.
`guardrails-fixture-update` adds, changes and deletes cases, and every write is a revision naming this
tool. `guardrails-coverage` answers which domains blocked in recent sessions and which never did, and
a domain that never fired is unproven. A case is one call and the verdict it deserves, and every rule
has one case that must be stopped and one that must be released. A run reads the store again first, so
it grades the rules as they stand.
