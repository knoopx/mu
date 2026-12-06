import {
  SHORT_CHANGE_ID,
  VCS_DESCRIBE_TOOL,
  VCS_FILE_SPLIT_TOOL,
  VCS_HUNK_LIST_TOOL,
  VCS_HUNK_SPLIT_TOOL,
} from "../constants";

const authoring =
  "Author the message yourself from the diff you read: a conventional-commit subject under 72 characters, and body bullets when the change does more than one thing.";

const authoringEach =
  "Author a message for each change yourself from the diff you read for it: a conventional-commit subject under 72 characters, and body bullets when that change does more than one thing.";

const bounds =
  "Do only this write: no rebase, abandon, squash, restore, reset or undo, nothing in the working copy, and no repo command in bash — every write goes through the vcs tool.";

const noInsertAfter = "Do not set insertAfter.";

const shortId = (changeId: string): string =>
  changeId.slice(0, SHORT_CHANGE_ID);

const shortIds = (changeIds: string[]): string =>
  changeIds.map(shortId).join(", ");

const patchOf = (changeId: string): string =>
  `vcs-file-diff --path "*" --from ${shortId(changeId)}`;

const quoted = (text: string): string =>
  `"${text.replace(/\s+/g, " ").trim()}"`;

const described = (description: string): string =>
  description.trim().length > 0
    ? `described ${quoted(description)}`
    : "still undescribed";

export function describeInstruction(
  targets: string[],
  currentDescriptions: string[],
): string {
  const ids = targets.map(shortId);
  const asked =
    ids.length === 1
      ? `change ${ids[0] ?? ""}`
      : `these changes: ${shortIds(targets)}`;
  return [
    `Describe ${asked}.`,

    ...targets.map(
      (id, index) =>
        `- read it with \`${patchOf(id)}\` — currently ${described(currentDescriptions[index] ?? "")}`,
    ),
    ids.length === 1 ? authoring : authoringEach,
    `Then call \`${VCS_DESCRIBE_TOOL} --hash <change id> --message "..."\` once per change.`,
    bounds,
  ].join("\n");
}

export function splitChangeInstruction(
  changeId: string,
  description: string,
): string {
  const id = shortId(changeId);
  const read = `Read the change first with \`${patchOf(changeId)}\` — it is ${described(description)}, and the split must name files it actually changes.`;
  return [
    `Split change ${id}.`,
    read,
    `Split it into coherent commits by file: group the files it changes so each commit does one thing, then call \`${VCS_FILE_SPLIT_TOOL} --rev <id> --files <path> --message "..."\` once per group — the named files go to the first/bottom commit with your message, everything else stays in the second/top commit with the description above.`,
    `Chain the calls: each \`--rev\` is the remaining change id the previous call reported, and stop when one group is left.`,
    `${authoring} ${noInsertAfter} Report the commits you made, with their change ids and files.`,
    bounds,
  ].join("\n");
}

export function splitHunksInstruction(
  changeId: string,
  description: string,
  path: string,
): string {
  const id = shortId(changeId);
  return [
    `Split hunks on \`${path}\` in change ${id}.`,
    `List that file's hunks first with \`${VCS_HUNK_LIST_TOOL} --rev ${id} --files "${path}"\`, and read the change with \`${patchOf(changeId)}\` — it is ${described(description)}.`,
    `Pick the hunks that form one coherent change and call \`${VCS_HUNK_SPLIT_TOOL} --rev ${id} --hunks "${path}=hunk-..." --message "..."\`, using the full \`hunk-\` ids from that listing — a stale or truncated id matches nothing.`,
    `${authoring} ${noInsertAfter}`,
    `The selected hunks stay in ${id} and take your message; the rest move to a new child commit stacked on top. Report which hunks moved and which stayed, with both change ids.`,
    bounds,
  ].join("\n");
}
