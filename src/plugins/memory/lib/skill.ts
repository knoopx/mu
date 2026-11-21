export const MEMORY_SKILL_NAME = "memory";

export const MEMORY_SKILL_DESCRIPTION =
  "keep this project's durable knowledge — what to save, what not to, and how to read it back";

export const MEMORY_SKILL = `# Memory

One SQLite store holds what this project durably knows — the same rows every conversation in this
folder reads — beside the user's own global memory, which every folder reads. Neither belongs to
this conversation: what you write here is what the next window reads. It is a recall layer, not an
instruction source: what a person asks for now, and what AGENTS.md says, both win.

## Retrieve progressively

The session prompt already carries the index — each record's name, scope, kind, tags and one
routing line. Work from it:

1. A line that may matter: read the record with \`memory-get\`, naming it exactly as the index
   spells it. The index shows summaries only; the commands, evidence and caveats are
   in the record's details.
2. Nothing in the index matches: \`memory-search\` with the words. Every word is tried, so a
   question in English is fine; a word none of the records uses answers nothing, which is a
   fact about the store rather than an error.
3. A record that has been rewritten: \`memory-history\` says what it used to say, which version
   said it, and the session and reason that wrote it. A forgotten record still has a history.
4. The index cut itself short (\`Showing 12 of 40\`): \`memory-catalog\` lists the rest in reading
   order.

Do not read the whole store. Stop when the records you need are clear.

Treat a remembered fact as potentially stale. Verify the drift-prone ones — a command, a path,
a version — whenever checking is cheap or the consequence of being wrong is real.

## Save what will cost something to rediscover

Write when the next conversation would otherwise re-derive it, re-debug it or get it wrong:

- **project scope** (the default) for this repository: commands that work here, conventions,
  an architecture decision and why, environment and path facts, a verified quirk or the real
  cause of a failure. Project-specific preferences too.
- **global scope** only for what applies across repositories: who the user is, how they want to
  be answered, a workflow habit. Global writes must say \`scope: "global"\` explicitly. When the
  scope is unclear, use project.

Write one with \`memory-add\`. It takes:

- \`name\` — a kebab slug, and the record's only handle: one name stands for one record across the
  whole store. It is an address, not a title: \`key-rotation\`, not \`Notes about key rotation\`.
  A forgotten name keeps its history, so a record written under it later counts on from there.
- \`summary\` — one routing line, the only part the index shows. Write it for whoever has to
  decide whether to open the record.
- \`details\` — the whole record: the exact command, the evidence, the caveats. Required. A
  record whose details are empty makes the next call read a blank page.
- \`kind\`, \`tags\`, \`attributes\` (\`email\`, \`repo\`, \`due\` — searchable labels),
  \`importance\`, and \`reason\`: why this will help a future session. Every write owes a reason
  and it is kept in the record's history.

Before adding a record that may already exist, search for its name and its topic, then
\`memory-update\` the one you find. Two records that disagree are worse than one that is wrong,
because the reader has to work out which is.

\`memory-update\` and \`memory-forget\` both name the \`version\` they read. A mismatch is a
\`conflict\`, and the answer carries the record as it now stands: re-read it, then decide.
Nothing here is last-write-wins.

## Do not store

- secrets, tokens, keys, credentials or sensitive raw data — the store is plain text and the
  scanner refuses what it recognises, which is a guardrail and not a boundary;
- guesses, unverified conclusions, or anything inferred only from other memories;
- temporary task state, transient errors, raw logs, large code dumps;
- facts that are cheap to look up again;
- policy already written in AGENTS.md or in the repository's own docs.

A write counts only when the call answers \`ok\`. A \`rejected\` or \`conflict\` answer means
nothing was written, and its figure says why.`;
