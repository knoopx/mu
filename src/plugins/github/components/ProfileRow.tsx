import type { JSX } from "react";

import { Band, Prose } from "./chrome";
import type { GithubToolView } from "../lib/toolView";

export function ProfileRow({ view }: { view: GithubToolView }): JSX.Element {
  return (
    <>
      <Band first>
        <Prose source={view.body} />
      </Band>
    </>
  );
}
