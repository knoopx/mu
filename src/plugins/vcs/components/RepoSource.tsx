import { createContext, useContext, type ReactNode } from "react";
import {
  jjOpHeadPath,
  type Bookmark,
  type Change,
  type FileChange,
} from "adwaita-gpuix";
import {
  findWorkspaceRoot,
  getCurrentChangeId,
  getRawDiff,
  listBookmarks,
  loadChanges,
  loadChangedFiles,
  loadFileBytes,
} from "../lib/repo";
import {
  runOplog,
  runOpPatch,
  type OplogOutcome,
  type OpPatchOutcome,
} from "../lib/ops";

export interface RepoSource {
  workspaceRoot(cwd: string): string | null;

  opHeadPath(cwd: string): string | null;

  changes(revset: string): Promise<Change[]>;

  bookmarks(): Promise<Bookmark[]>;

  currentChangeId(): Promise<string | null>;

  changedFiles(changeId: string): Promise<FileChange[]>;

  diff(changeId: string, filePath?: string): Promise<string>;

  fileBytes(
    changeId: string,
    filePath: string,
    at: "change" | "parent",
  ): Promise<Uint8Array | null>;

  oplog(
    limit: number,
    offset: number,
    oldestFirst: boolean,
  ): Promise<OplogOutcome>;

  opPatch(op: string): Promise<OpPatchOutcome>;
}

const LIVE_REPO: RepoSource = {
  workspaceRoot: (cwd) => {
    try {
      return findWorkspaceRoot(cwd);
    } catch {
      return null;
    }
  },
  opHeadPath: (cwd) => {
    try {
      return jjOpHeadPath(findWorkspaceRoot(cwd));
    } catch {
      return null;
    }
  },
  changes: (revset) => loadChanges(revset),
  bookmarks: () => listBookmarks(),
  currentChangeId: () => getCurrentChangeId(),
  changedFiles: (changeId) => loadChangedFiles(changeId),
  diff: (changeId, filePath) => getRawDiff(changeId, filePath),
  fileBytes: (changeId, filePath, at) => loadFileBytes(changeId, filePath, at),
  oplog: (limit, offset, oldestFirst) => runOplog(limit, offset, oldestFirst),
  opPatch: (op) => runOpPatch(op),
};

const RepoSourceContext = createContext<RepoSource>(LIVE_REPO);

export function RepoSourceProvider(props: {
  source: RepoSource;
  children: ReactNode;
}) {
  return (
    <RepoSourceContext.Provider value={props.source}>
      {props.children}
    </RepoSourceContext.Provider>
  );
}

export const useRepoSource = (): RepoSource => useContext(RepoSourceContext);
