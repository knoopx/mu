import { diffRowsOf, diffRowsShown, type DiffRow } from "adwaita-gpuix";

export const MAX_PATCH_ROWS = 40;

export const PATCH_CONTEXT = 3;

export interface PatchCut {
  fileHeader?: boolean;
}

export interface PatchPreview {
  patch: string;

  rows: readonly DiffRow[];

  hidden: number;
}

let read: {
  patch: string;
  fileHeader: boolean;
  view: PatchPreview;
};

export function patchPreviewOf(
  patch: string,
  { fileHeader = false }: PatchCut = {},
): PatchPreview {
  if (
    read !== undefined &&
    read.patch === patch &&
    read.fileHeader === fileHeader
  )
    return read.view;

  const shown = diffRowsShown(diffRowsOf(patch), {
    context: PATCH_CONTEXT,
    maxRows: MAX_PATCH_ROWS,
    fileHeader,
  });
  const view: PatchPreview = { patch, rows: shown.rows, hidden: shown.hidden };
  read = { patch, fileHeader, view };
  return view;
}
