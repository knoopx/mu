import { diffBlocks, filePatchStats, type FileChange } from "adwaita-gpuix";

export interface OpPatchFile extends FileChange {
  patch: string;
}

export function opPatchFiles(patch: string): OpPatchFile[] {
  return diffBlocks(patch)
    .map((block) => ({
      path: block.path,
      ...filePatchStats(block.patch),
      patch: block.patch,
    }))
    .sort((a, b) => a.path.localeCompare(b.path));
}
