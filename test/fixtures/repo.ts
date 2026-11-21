import type { Bookmark, Change, FileChange } from "adwaita-gpuix";
import type { RepoSource } from "../../src/plugins/vcs/components/RepoSource";
import type {
  OplogOutcome,
  OpPatchOutcome,
} from "../../src/plugins/vcs/lib/ops";
import type { OplogRow } from "../../src/plugins/vcs/types";

const CHANGES: Change[] = [
  {
    change_id: "lwkqvtz4pwus",
    commit_id: "2b7f60d4ac19",
    description: "docs(readme): what the changes scenes show",
    author: "dana",
    timestamp: "2026-11-14 09:41:12 +01:00",
    immutable: false,
    empty: false,
    has_conflicts: false,

    parents: ["563c2add2d1f"],
  },
  {
    change_id: "xuxtywxwsupv",
    commit_id: "563c2add2d1f",
    description:
      "fix(env): keep mu's loader paths out of the children it spawns",
    author: "dana",
    timestamp: "2026-11-13 21:04:38 +01:00",
    immutable: false,
    empty: false,
    has_conflicts: false,
    parents: ["31d1e6d70659"],
  },
  {
    change_id: "suywnypuzmsz",
    commit_id: "31d1e6d70659",
    description: "chore(deps): bump the adwaita-gpuix source pin to ac89bb4",
    author: "dana",
    timestamp: "2026-11-12 18:22:05 +01:00",
    immutable: false,
    empty: false,
    has_conflicts: false,

    parents: ["9c1f4b7ad2e6"],
  },
];

const BOOKMARKS: Bookmark[] = [
  {
    name: "main",
    change_id: "lwkqvtz4pwus",
    description: "docs(readme): what the changes scenes show",
    author: "dana",
    remote: "",
    reference: "refs/heads/main",
  },
  {
    name: "release",
    change_id: "suywnypuzmsz",
    description: "chore(deps): bump the adwaita-gpuix source pin to ac89bb4",
    author: "dana",
    remote: "origin",
    reference: "origin/release",
  },
];

const CHANGES_BY_REVSET: Record<string, Change[]> = {
  "ancestors(@, 50) ~ root()": CHANGES,
  "visible_heads()": CHANGES.slice(0, 1),
  "conflicts()": [],
  "mine()": CHANGES,
  "bookmarks()": CHANGES.filter((change) =>
    BOOKMARKS.some((bookmark) => bookmark.change_id === change.change_id),
  ),
  "committer_date(after:'30 days ago')": CHANGES,
};

const CHANGED_FILES: FileChange[] = [
  { status: "M", path: "README.md", insertions: 12, deletions: 4 },
  {
    status: "M",
    path: ".storybook/fixtures/scenes/change-stack.ts",
    insertions: 38,
    deletions: 0,
  },
  {
    status: "M",
    path: "src/plugins/core/components/composer/panels.tsx",
    insertions: 21,
    deletions: 7,
  },
];

const PATCH = [
  "diff --git a/README.md b/README.md",
  "index 1a4b8c2..9f0d7e4 100644",
  "--- a/README.md",
  "+++ b/README.md",
  "@@ -18,10 +18,18 @@",
  " ## Changes",
  " ",
  "-![the change stack](stories/Changes/panel.png)",
  "+![the change stack](stories/Changes/panel.png)",
  "+![the operation log](stories/Changes/oplog.png)",
  "+",
  "+Two panels over the same repository: the stack of changes the working copy",
  "+stands on, and jj's own record of how it got there.",
  " ",
  " Each row says what the change is, and the preview pane says what it did.",
  " ",
].join("\n");

const OPLOG: OplogRow[] = [
  {
    op: "01K3F9A4Q0",
    time: "12:31:12",
    parents: "01K3F98Y7M",
    description: "abandon 1c7f9a44",
  },
  {
    op: "01K3F98Y7M",
    time: "12:30:58",
    parents: "01K3F97T2B",
    description: "squash lwkqvtz4pwus",
  },
  {
    op: "01K3F97T2B",
    time: "12:29:40",
    parents: "01K3F96H0W",
    description: "describe 2b7f60d4ac19",
  },
  {
    op: "01K3F96H0W",
    time: "12:28:03",
    parents: "01K3F95C1L",
    description: "new change 563c2add2d1f",
  },
  {
    op: "01K3F95C1L",
    time: "11:58:47",
    parents: "01K3F94A9K",
    description: "undo",
  },
  {
    op: "01K3F94A9K",
    time: "11:52:20",
    parents: "",
    description: "rebase lwkqvtz4pwus",
  },
];

const OP_PATCH = [
  "diff --git a/README.md b/README.md",
  "index 9f0d7e4..1a4b8c2 100644",
  "--- a/README.md",
  "+++ b/README.md",
  "@@ -18,8 +18,10 @@",
  " ## Changes",
  " ",
  " ![the change stack](stories/Changes/panel.png)",
  "-![the operation log](stories/Changes/oplog.png)",
  "-",
  "-Two panels over the same repository: the stack of changes the working copy",
  "-stands on, and jj's own record of how it got there.",
  "+",
  " Each row says what the change is, and the preview pane says what it did.",
].join("\n");

export const STAGE_REPO: RepoSource = {
  workspaceRoot: () => process.cwd(),

  opHeadPath: () => null,

  changes: async (revset) => CHANGES_BY_REVSET[revset] ?? CHANGES,
  bookmarks: async () => BOOKMARKS,

  currentChangeId: async () => CHANGES[0].change_id,
  changedFiles: async () => CHANGED_FILES,
  diff: async (_changeId, filePath) =>
    filePath === undefined || filePath === "README.md" ? PATCH : "",
  fileBytes: async () => null,
  oplog: async (): Promise<OplogOutcome> => ({
    status: "ok",
    rows: OPLOG,
    error: "",
  }),
  opPatch: async (): Promise<OpPatchOutcome> => ({
    status: "ok",
    patch: OP_PATCH,
    error: "",
  }),
};

const stamp = (minutesAgo: number): string => {
  const at = new Date(Date.now() - minutesAgo * 60_000);
  const pad = (n: number): string => String(n).padStart(2, "0");
  return (
    `${String(at.getFullYear())}-${pad(at.getMonth() + 1)}-${pad(at.getDate())} ` +
    `${pad(at.getHours())}:${pad(at.getMinutes())}:${pad(at.getSeconds())} +01:00`
  );
};

interface Row {
  change: string;
  commit: string;
  description: string;
  age: number;

  parents: string[];
  bookmark?: string;
  remote?: string;
}

const STACK: Row[] = [
  {
    change: "vkvyrlskqkpu",
    commit: "8c1f4ba20d7e",
    description:
      "docs(readme): one screen for every feature, and no prose over it",
    age: 6,
    parents: ["563c2add2d1f"],
    bookmark: "main",
  },
  {
    change: "lwkqvtz4pwus",
    commit: "563c2add2d1f",
    description:
      "fix(board): the rule reports the size it laid out, back to the store",
    age: 38,
    parents: ["31d1e6d70659"],
  },
  {
    change: "xuxtywxwsupv",
    commit: "31d1e6d70659",
    description:
      "feat(panes): a view states its own height, and the split obeys it",
    age: 74,
    parents: ["9c1f4b7ad2e6"],
  },
  {
    change: "suywnypuzmsz",
    commit: "9c1f4b7ad2e6",
    description:
      "feat(processes): a pane for the programs this conversation started",
    age: 168,
    parents: ["7ab2e0c44f19"],
  },
  {
    change: "zuwtrxnksyvt",
    commit: "7ab2e0c44f19",
    description: "feat(plan): time each step inside the interval the log ran",
    age: 205,
    parents: ["4de90b7c1a53"],
  },
  {
    change: "yqvpwtsruoxz",
    commit: "4de90c7c1a53",
    description:
      "fix(lanes): the rail meets the next point where its own box begins",
    age: 312,
    parents: ["c7f13ad90b28"],
  },
  {
    change: "wtrsuyqvwzxp",
    commit: "c7f13ad90b28",
    description: "chore(deps): pin the adwaita-gpuix source at ac89bb4",
    age: 430,
    parents: ["e2b648ff7d10"],
    bookmark: "release",
    remote: "origin",
  },
  {
    change: "vpqxrwtuyzqw",
    commit: "e2b648ff7d10",
    description:
      "feat(skills): the shelf is a graph — ties both ways, and the dangling names",
    age: 620,
    parents: ["1f8c3b7a94e6"],
  },
  {
    change: "uopwvqzxrtyv",
    commit: "1f8c3b7a94e6",
    description:
      "feat(memory): review what the project remembers, and vouch for it",
    age: 1_490,
    parents: ["88a1ce5d20b4"],
  },
  {
    change: "tzqnupvwxsru",
    commit: "88a1ce5d20b4",
    description:
      "feat(duckdb): one engine per window, one database per conversation",
    age: 1_720,
    parents: ["b5d07f61c8ae"],
  },
  {
    change: "sxrpotwyqzvt",
    commit: "b5d07f61c8ae",
    description:
      "fix(pictures): the Escape that closed a picture stopped the turn",
    age: 2_900,
    parents: ["6c92e4a0d7f3", "0d4b81ce76af"],
  },
  {
    change: "rqzonupxwyts",
    commit: "6c92e4a0d7f3",
    description:
      "feat(toolsets): every tool declares its group, and the group is loaded on demand",
    age: 3_560,
    parents: ["a37f5b9e12cd"],
  },
  {
    change: "qpzyxwvutsrq",
    commit: "0d4b81ce76af",
    description: "fix(lenses): keep the seam the agent drew itself",
    age: 3_900,
    parents: ["a37f5b9e12cd"],
    bookmark: "lenses",
  },
  {
    change: "ponmlkjihgfe",
    commit: "a37f5b9e12cd",
    description:
      "feat(composer): a panel closes on the choice it was opened for",
    age: 5_760,
    parents: [],
  },
];

const stackChanges = (): Change[] =>
  STACK.map((row) => ({
    change_id: row.change,
    commit_id: row.commit,
    description: row.description,
    author: "dana",
    timestamp: stamp(row.age),
    immutable: false,
    empty: false,
    has_conflicts: false,
    parents: row.parents,
  }));

const stackBookmarks = (): Bookmark[] =>
  STACK.filter((row) => row.bookmark !== undefined).map((row) => ({
    name: row.bookmark as string,
    change_id: row.change,
    description: row.description,
    author: "dana",
    remote: row.remote ?? "",
    reference:
      row.remote === undefined
        ? `refs/heads/${String(row.bookmark)}`
        : `${row.remote}/${String(row.bookmark)}`,
  }));

const STACK_FILES: FileChange[] = [
  { status: "M", path: "README.md", insertions: 96, deletions: 41 },
  {
    status: "M",
    path: "test/ui/screens.test.tsx",
    insertions: 188,
    deletions: 22,
  },
  {
    status: "A",
    path: "test/fixtures/repo.ts",
    insertions: 143,
    deletions: 0,
  },
  {
    status: "M",
    path: "test/stage/window.tsx",
    insertions: 31,
    deletions: 6,
  },
];

const STACK_PATCH = [
  "diff --git a/README.md b/README.md",
  "index 1a4b8c2..9f0d7e4 100644",
  "--- a/README.md",
  "+++ b/README.md",
  "@@ -4,32 +4,44 @@",
  " A GPU-rendered desktop client for the pi coding agent.",
  " ",
  "-## The log",
  "-A session mid-answer, the bar reading its own figures",
  "+## The transcript",
  "+",
  "+Every call is a row: the command, the time it took, and the figures the",
  "+program printed — a test tally, a search's hits, a patch's two counts.",
  "+",
  " ![the transcript](docs/screens/log.png)",
  "+",
  "+## Composer panels",
  "+",
  "+A band over the draft for every task: files, models, thinking, history,",
  "+the change stack, the tree, the skills list, the memories.",
  "+",
  "+![composer panels](docs/screens/panels.png)",
].join("\n");

export const STACK_REPO: RepoSource = {
  ...STAGE_REPO,
  changes: async (revset) => (revset === "conflicts()" ? [] : stackChanges()),
  bookmarks: async () => stackBookmarks(),
  currentChangeId: async () => STACK[0].change,
  changedFiles: async () => STACK_FILES,
  diff: async (_changeId, filePath) =>
    filePath === undefined || filePath === "README.md" ? STACK_PATCH : "",
};
