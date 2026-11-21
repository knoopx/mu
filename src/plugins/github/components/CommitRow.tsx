import type { JSX } from "react";

import { ChangesetCard } from "./Changeset";
import type { GithubToolView } from "../lib/toolView";

export function CommitRow({ view }: { view: GithubToolView }): JSX.Element {
  return <ChangesetCard view={view} />;
}
