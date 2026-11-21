import type { JSX } from "react";
import {
  Column,
  FileChangeRow,
  fileRowStats,
  type FileRowData,
} from "adwaita-gpuix";
import { Band, Prose } from "./chrome";
import type { GithubToolView } from "../lib/toolView";
import type { GithubRow } from "../types";

function changeCountsOf(figure: string): {
  insertions: number;
  deletions: number;
} {
  const digits = figure.match(/\d+/g) ?? [];
  return {
    insertions: Number(digits[0] ?? 0),
    deletions: Number(digits[1] ?? 0),
  };
}

function Changeset({ rows }: { rows: GithubRow[] }): JSX.Element | null {
  const files: FileRowData[] = rows.map((row) => ({
    status: row.state,
    path: row.name,
    ...changeCountsOf(row.figure),
  }));
  if (files.length === 0) return null;

  const stats = fileRowStats(files);

  return (
    <Column gap={0} style={{ minWidth: 0 }}>
      {files.map((file, index) => (
        <FileChangeRow
          key={`${file.path}-${String(index)}`}
          file={file}
          stats={stats}
          focused={false}
          height={24}
        />
      ))}
    </Column>
  );
}

export function ChangesetCard({ view }: { view: GithubToolView }): JSX.Element {
  return (
    <>
      <Band first>
        <Changeset rows={view.rows} />
      </Band>
      <Band>
        <Prose source={view.body} />
      </Band>
    </>
  );
}
