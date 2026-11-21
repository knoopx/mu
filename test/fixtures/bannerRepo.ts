import type { Bookmark, Change } from "adwaita-gpuix";
import type { RepoSource } from "../../src/plugins/vcs/components/RepoSource";

const DAY = 86_400_000;

function stamp(daysAgo: number, hour = 12): string {
  const at = new Date(Date.now() - daysAgo * DAY);
  at.setHours(hour, 12, 0, 0);
  const pad = (n: number): string => String(n).padStart(2, "0");
  return `${at.getFullYear()}-${pad(at.getMonth() + 1)}-${pad(at.getDate())} ${pad(at.getHours())}:${pad(at.getMinutes())}`;
}

const hex = (seed: string): string =>
  `${seed}${"0".repeat(12 - seed.length)}${"a".repeat(12)}`.slice(0, 24);

interface Row {
  change: string;
  description: string;
  daysAgo: number;
  bookmarks?: string[];
  conflicts?: boolean;
  descriptionless?: boolean;
}

const ROWS: Row[] = [
  {
    change: "spuqvwzw",
    description: "",
    daysAgo: 0.02,
    descriptionless: true,
  },
  {
    change: "tpqzuxvm",
    description:
      "fix(ask): reserve the hint strip in the ask panel's row count",
    daysAgo: 1,
    bookmarks: ["main"],
  },
  {
    change: "wtmzxstw",
    description: "fix(attachments): anchor the photo strip crop on the frame",
    daysAgo: 3,
  },
  {
    change: "vqkzwmtu",
    description: "fix(composer): window the panel list by cursor, not by fit",
    daysAgo: 8,
  },
  {
    change: "lpqzuxvk",
    description: "feat(composer): reverse search the prompt history on Ctrl+R",
    daysAgo: 17,
  },
  {
    change: "qkzplmwt",
    description: "fix(vcs): keep the changes panel in one scroll pane",
    daysAgo: 34,
  },
  {
    change: "rymktsvw",
    description:
      "feat(interaction): ask-user in the composer slot, hint bar as the footer",
    daysAgo: 52,
  },
  {
    change: "xuvznqpo",
    description:
      "fix(attachments): honour the orientation tag in the photo strip",
    daysAgo: 95,
    bookmarks: ["exif"],
    conflicts: true,
  },
  {
    change: "mtpqzvwk",
    description: "merge(exif): the orientation-aware strip into main",
    daysAgo: 93,
  },
  {
    change: "zlptqykn",
    description:
      "feat(search): web search through duckduckgo, results in the log",
    daysAgo: 96,
    bookmarks: ["origin/release"],
  },
  {
    change: "wqpsxvuz",
    description:
      "feat(attachments): paste images and keep the pixels in the transcript",
    daysAgo: 74,
  },
  {
    change: "nqzxwvur",
    description:
      "feat(session): saved sessions per project, previewed on arrow",
    daysAgo: 100,
  },
];

const CHANGES: Change[] = ROWS.map((row, index) => ({
  change_id: row.change,
  commit_id: hex(row.change),
  description: row.descriptionless ? "(no description set)" : row.description,
  author: "dana",
  timestamp: stamp(row.daysAgo),
  immutable: false,
  empty: row.descriptionless === true,
  has_conflicts: row.conflicts === true,

  parents: index + 1 < ROWS.length ? [hex(ROWS[index + 1].change)] : [],
}));

const BOOKMARKS: Bookmark[] = ROWS.flatMap((row) =>
  (row.bookmarks ?? []).map((name) => ({
    name: name.includes("/") ? (name.split("/")[1] ?? name) : name,
    change_id: row.change,
    description: row.description,
    author: "dana",
    remote: name.includes("/") ? (name.split("/")[0] ?? "") : "",
    reference: name.includes("/") ? name : `refs/heads/${name}`,
  })),
);

export const BANNER_REPO: RepoSource = {
  workspaceRoot: () => "/repo",
  opHeadPath: () => null,
  changes: async () => CHANGES,
  bookmarks: async () => BOOKMARKS,
  currentChangeId: async () => CHANGES[0].change_id,
  changedFiles: async () => [],
  diff: async () => "",
  fileBytes: async () => null,
  oplog: async () => ({ status: "ok", rows: [], error: "" }),
  opPatch: async () => ({ status: "ok", patch: "", error: "" }),
};
