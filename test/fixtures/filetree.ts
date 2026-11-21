// The file tree a test names. Its folders and files are held on the in-memory
// disk, so the app reads them with its own filesystem calls: the fixture answers
// nothing, and no test touches the machine that runs it.
import { fakeDisk } from "../disk";

export interface StagedEntry {
  name: string;
  directory?: boolean;
}

export const FILETREE_CWD = "/mu/staged/filetree";

export const FILETREE_LISTINGS: Record<string, readonly StagedEntry[]> = {
  [FILETREE_CWD]: [
    { name: "LICENSE" },
    { name: "README.md" },
    { name: "assets", directory: true },
    { name: "docs", directory: true },
    { name: "package.json" },
    { name: "src", directory: true },
  ],
  [`${FILETREE_CWD}/assets`]: [{ name: "logo.svg" }, { name: "screen.png" }],
  [`${FILETREE_CWD}/docs`]: [{ name: "guide.md" }],
  [`${FILETREE_CWD}/src`]: [
    { name: "app.tsx" },
    { name: "lib", directory: true },
  ],
  [`${FILETREE_CWD}/src/lib`]: [{ name: "engine.ts" }],
};

export const PATHTREE_CWD = "/mu/staged/paths";

export const PATHTREE_LISTINGS: Record<string, readonly StagedEntry[]> = {
  [PATHTREE_CWD]: [{ name: "src", directory: true }],
  [`${PATHTREE_CWD}/src`]: [{ name: "plugins", directory: true }],
  [`${PATHTREE_CWD}/src/plugins`]: [{ name: "core", directory: true }],
  [`${PATHTREE_CWD}/src/plugins/core`]: [{ name: "lib", directory: true }],
  [`${PATHTREE_CWD}/src/plugins/core/lib`]: [
    { name: "agent", directory: true },
    { name: "composer", directory: true },
    { name: "session", directory: true },
    { name: "utils", directory: true },
  ],
  [`${PATHTREE_CWD}/src/plugins/core/lib/agent`]: [
    { name: "index.ts" },
    { name: "turn.ts" },
  ],
  [`${PATHTREE_CWD}/src/plugins/core/lib/composer`]: [{ name: "mode.ts" }],
  [`${PATHTREE_CWD}/src/plugins/core/lib/session`]: [
    { name: "chatSession.ts" },
  ],
  [`${PATHTREE_CWD}/src/plugins/core/lib/utils`]: [{ name: "time.ts" }],
};

export const FILETREE_ABSENT = [
  "Rust",
  "JavaScript",
  "Data",
  "Audio & video",
] as const;

export const SOURCETREE_CWD = "/mu/staged/symbols";

/** The folders and files a panel lists, standing on the disk it reads. */
export function holdFileTree(
  listings: Record<string, readonly StagedEntry[]> = {
    ...FILETREE_LISTINGS,
    ...PATHTREE_LISTINGS,
  },
): void {
  for (const [folder, entries] of Object.entries(listings)) {
    fakeDisk.holdFolder(folder);
    for (const entry of entries) {
      const full = `${folder}/${entry.name}`;
      if (entry.directory === true) fakeDisk.holdFolder(full);
      else fakeDisk.hold(full, "");
    }
  }
}

/** A project whose files are read for their source: parsed, previewed, opened. */
export function holdSourceTree(
  files: Record<string, string>,
  root: string = SOURCETREE_CWD,
): string {
  for (const [name, text] of Object.entries(files))
    fakeDisk.hold(`${root}/${name}`, text);
  return root;
}
