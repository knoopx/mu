import type { JSX } from "react";

import { Band } from "./chrome";
import {
  FileTreeRows,
  type FileTreeEntry,
} from "../../core/components/FileTreeRows";
import type { GithubToolView } from "../lib/toolView";
import type { GithubRow } from "../types";

const entryOf = (row: GithubRow): FileTreeEntry => ({
  name: row.name,
  type: row.state,
  size: row.figure,
  when: "",
  executable: false,
  unreadable: false,
  path: "",
});

export function TreeRow({ view }: { view: GithubToolView }): JSX.Element {
  return (
    <Band first>
      <FileTreeRows entries={view.rows.map(entryOf)} />
    </Band>
  );
}
