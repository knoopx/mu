import type { JSX } from "react";

import { Band, Prose } from "./chrome";
import { Thread } from "./Thread";
import type { GithubToolView } from "../lib/toolView";

export function IssueRow({ view }: { view: GithubToolView }): JSX.Element {
  return (
    <>
      <Band first>
        <Prose source={view.body} />
      </Band>
      <Band>
        <Thread rows={view.rows} />
      </Band>
    </>
  );
}
