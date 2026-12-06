export const JUJUTSU_SKILL_NAME = "jujutsu";

export const JUJUTSU_SKILL_DESCRIPTION =
  "drive this folder's change stack — the change to open before work starts, what to read before a write, the writes the vcs tools make, and the proof a rewrite lost nothing";

export const JUJUTSU_SKILL = `# The change stack

This folder is a jujutsu repository: a line of changes, each with a change id that survives a
rewrite and a commit hash that does not. The \`vcs-*\` tools read it and write it.

## Who writes history

The \`vcs-jj-history-write\` rule is armed here. Read the repository as freely as you like; never
write its history with \`jj\` or \`git\` in bash. Every write goes through a vcs tool, and only on an
explicit request — the user's own words, or an instruction the change stack panel sent. Opening an
empty change before the work is the one write that does not wait, and the next section says why. When a write
is wanted but belongs to the human, name the exact command in the reply and let them run it. Never
route a history write through a script file to slip past the guard: the rule names the activity, not
the command line.

jj keeps what it rewrites. An abandoned change, a superseded commit and every operation stay
readable, so a mistake is recoverable — but restoring an operation moves the whole workspace back,
not one change. Take the restore point before a chain of writes (\`vcs-oplog --limit 1\` answers the
newest operation id) and leave it in the transcript; the human restores it with \`jj op restore <id>\`.

## Where the \`vcs-*\` commands stand

This build names one tool to the model, \`nu\`, and every \`vcs-*\` read and write is a command inside
it: \`vcs-new "feat(vcs): read the fold as one change"\`. A session opened with the vcs tools named
active can also call them as tools. When a \`vcs-*\` name is not in the tool list, do not go looking
for it elsewhere: run it as a command, and \`help vcs-new\` answers the words it takes.

Every argument goes in the way nu takes one: a value after the name, or \`--flag value\` for a named
one — \`vcs-file-diff --path "*" --from <rev>\`, \`vcs-log --oldest_first --limit 5\`. A call written
\`name(key=value)\` is not nu: it does not parse, and the bare \`key=value\` form hands the tool the
whole \`key=value\`, so a revset call fails on the \`key=\`. Read the names from \`help <tool>\` rather
than recalling them. Never sound out a write tool's syntax with a throwaway call either: a write
tool writes whatever it is handed, and a mangled file list still splits, leaving empty changes in
the line.

## Open a change before the work: \`vcs-new --message\`

jj files every edit in the working copy, so a session that never opens a change ends with one change
carrying the parser, the icon fix and the README. One change is one thing the repository can name,
move, fold or abandon on its own, and the description is written best before the diff exists. So
when the user asks for a distinct piece of work, call \`vcs-new\` first, with the intent as its
message, and let the edits land on that change.

- This is the one write the tools make on their own initiative: it adds an empty change and moves
  \`@\`, rewrites no content, and costs the human nothing to undo. Everything else on this page —
  fold, split, describe — still waits for the user's own words.
- \`message\` is required and is the intent, not a report: \`feat(vcs): read the fold as one change\`.
  \`vcs-describe\` rewrites it from the finished diff.
- The answer reports the new change's ids, the change it stands on, and the \`@\` it left. Leave
  \`parent\` out to open above the working copy; name one, or \`insertAfter\`, only when the user asked
  for the change somewhere in the middle of the stack.
- When \`@\` is already an empty, undescribed change, that change takes the message and no second
  empty change is opened above it — an empty change in the line is litter.
- When \`@\` is already an empty change carrying a description, nothing is written and the answer
  reports the open change: the work belongs there. Do not call the tool again to get around that.
- When \`@\` already holds work, the new change stands above it and that work stays where it is.
  Say so. Moving it down into the change that made it is a rewrite, and the human asks for it.

At the end of the work, read the line back with \`vcs-log\`: your work is one change, with one
description, and nothing of someone else's inside it. If it turned into two things while you were
working, split it; if a later change is a fix to an earlier one, that is a fold. Both are writes the
user asks for.

## Read before you write

- \`vcs-log\` answers change id, commit hash, author, date, the description's first line, parents,
  bookmarks and tags. Start there, and read the patch of what you are about to change with
  \`vcs-file-diff --path "*"\`.
- A big change answers megabytes. Do the reading inside one codemode script and return only the
  summary, never the text. Grep the patch for \`^diff --git\` for the complete file list, with its
  delete and rename markers.
- Never name a file you did not see in the patch. A fileset that matches nothing answers
  \`empty-selected\`, and that answer comes after the write: the revision is already split and the
  empty commit is already in the line. Count the group against the patch before the call, not after.
- An unscoped \`vcs-log\` also prints superseded predecessors: several rows sharing one change id with
  old commit hashes. That is not a duplicated write, and those rows are not in parent order. One
  change's own row is \`vcs-log --rev <change id>\`.
- A revset with no right side, such as \`A..\`, lists visible heads, and one of them may not be an
  ancestor of \`@\`; confirm with \`ancestors(@)\` before treating it as part of the line.
- \`vcs-conflicts\` answers before and after a rewrite, and \`vcs-oplog\` answers what was done to the
  repository and when.

## Fold changes with \`vcs-squash --from --into --message\`

Group by follow-up, not by topic: a later change belongs in an earlier one when it edits what that
one added — a fix a few commits down, a reflow of the tests the feature wrote, a leftover of a
rename, two halves of one README edit. Two independent features that share a domain name stay apart.

- The fold needs one description: the tool sets it in the same call, so the new message is written
  from both patches before the write, not patched afterwards.
- \`into\` keeps its change id and takes a new commit hash. \`from\` is emptied and abandoned, and its
  change id stops resolving straight after, so the tool reads both sides' ids before the write.
- A bookmark standing on \`into\` rides the rewrite. A bookmark standing on \`from\` moves to \`into\`.
  Say where each name landed: nobody expects a name to travel.
- A fold is clean when the source is the destination's child. Anything else can conflict, and a
  conflicting fold is still a completed write: the answer names the merged revision as conflicted,
  and \`vcs-conflicts\` lists the files. Never treat a conflict as the call having failed.
- Naming the same change on both sides writes nothing at all, and the message is not applied.
- If \`from\` was the working copy, the working copy silently gets a fresh empty change above the
  result, so the next read of \`@\` is a different change id. Give that change a message with
  \`vcs-new\`, or fold into it; do not leave an empty change under \`@\`.
- A stack rewrite rebases side heads too: work sitting off the line survives the fold. Say so and
  let the human abandon or rebase it — abandoning is theirs.

## Split one change with \`vcs-file-split\` and \`vcs-hunk-split\`

Each call leaves a **lower** commit carrying your message and an **upper** commit that keeps the
original description, so:

- Chain on \`remaining\`, never on \`selected\`: the next call's \`rev\` is the \`remaining\` change id the
  last call reported.
- The lower commit keeps the change id being split and the upper gets a fresh one, so the first
  change id you were given is the *first* peeled commit.
- Peel the biggest, most specific groups first and leave the group the original description really
  describes as the last \`remaining\`: it keeps that description unchanged. With no description at
  all, leave a group the diff explains by itself — one lock file, one vendored data file — as the top
  commit. Stop when one group is left.
- Do not set \`insertAfter\` unless asked. Paths go straight to a fileset, so a directory matches
  everything under it and a rename needs both sides named to travel whole.

For a change running to hundreds of files, classify before grouping: **comment** (every added and
removed line is a comment or blank — in \`.tsx\` the block comments span lines that carry no marker, so
a naive check misses them and they still belong here), **reformat** (removed text equals added text
once whitespace, commas, semicolons and parentheses are stripped), and **content**. The first two
become two mechanical commits and usually carry most of the files. Group only content by theme, and
confirm a theme by reading a couple of hunks per area: keywords such as \`figure\` or \`pane\` match
everywhere and name nothing.

- Assign every changed file to exactly one group, and check the group sizes sum to the patch's file
  count.
- A file cannot serve two groups. When one file mixes concerns, put it with the group holding its
  main change and say so in that group's message.
- Keep a version bump with the module that only works at the new version, and a test with the fixture
  it imports: check fixtures before peeling, because moving one later costs a write you were told
  not to make.
- Write each message from the diff, never from the stale description. Subject under 72 characters,
  counted, then \`- \` bullets when the commit does more than one thing.
- To split inside one file, \`vcs-hunk-list\` first: its hunk ids are what \`vcs-hunk-split\` takes.

## Prove a rewrite lost nothing

Content must not move when only the shape does.

- Compare the trees before and after: the diff from the old tip's commit hash to the new \`@\` is
  empty when every fold was content-neutral.
- For a split chain, read each commit's patch in one script and keep the file lists: they must be
  disjoint and must sum to the original patch's list. A rename is listed once in the patch and once
  in the commit that carried it, so compare on the new path.
- Then \`vcs-conflicts\`, then \`vcs-log\` for the new count, then check where each bookmark landed.
- Read the result back with \`vcs-log --oldest_first\` when you want the chain in parent order.

## Where the guardrails bite

- A bare \`jj new\`, \`jj squash\`, \`jj split\`, \`jj describe\`, \`jj desc\` or \`jj commit\` in bash is
  stopped; the rule that stops it releases the same command carrying \`-m\`, which is the form that
  never opens an editor. \`vcs-new\`, \`vcs-squash\`, \`vcs-file-split\` and \`vcs-describe\` carry the
  message for you.
- The flag grammar changes between jujutsu versions, and old web docs show a \`--from\` with \`-r\`
  pair the installed binary does not document. When a command's shape matters, read it from the
  binary (\`jj <subcommand> --help\`) rather than recalling it; the rule that stops bare history
  writes also stops those help reads, so a help read needs a release asked for by name.
- Apostrophes in a shell message are eaten by quote concatenation: \`-m 'a row''s figures'\` writes
  "a rows figures". That is why a command you hand the human should carry the message in double
  quotes, and why the tools pass it as an argument of their own.`;
