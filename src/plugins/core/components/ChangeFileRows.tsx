import {
  Column,
  FileChangeRow,
  fileRowStats,
  type FileRowData,
} from "adwaita-gpuix";
import type { JSX } from "react";

import type { ChangedFile } from "../lib/lenses/types";
import { ROW_HEIGHT } from "../lib/ui/tokens";

function rowDataOf(file: ChangedFile): FileRowData {
  return {
    status: file.status,
    path: file.path,
    insertions: file.insertions,
    deletions: file.deletions,
    ...(file.stat === undefined ? {} : { stat: file.stat }),
  };
}

export function ChangeFileRows({
  files,
}: {
  files: readonly ChangedFile[];
}): JSX.Element | null {
  const rows = files.map(rowDataOf);
  if (rows.length === 0) return null;

  const stats = fileRowStats(rows);

  return (
    <Column gap={0} style={{ minWidth: 0 }}>
      {rows.map((file, index) => (
        <FileChangeRow
          key={`${file.path}-${String(index)}`}
          file={file}
          stats={stats}
          focused={false}
          height={ROW_HEIGHT}
        />
      ))}
    </Column>
  );
}
