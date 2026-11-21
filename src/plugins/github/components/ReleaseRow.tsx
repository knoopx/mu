import type { JSX } from "react";

import { Band, Prose } from "./chrome";
import { ReleaseTrack } from "./ReleaseTrack";
import type { GithubToolView } from "../lib/toolView";

export function ReleaseRow({ view }: { view: GithubToolView }): JSX.Element {
  if (view.call.kind !== "release")
    return (
      <Band first>
        <ReleaseTrack rows={view.rows} />
      </Band>
    );

  return (
    <>
      <Band first>
        <Prose source={view.body} />
      </Band>
    </>
  );
}
