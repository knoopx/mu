import type { JSX } from "react";

import { Band } from "./chrome";
import { Hits } from "./Hits";
import type { GithubToolView } from "../lib/toolView";

export function SearchRow({ view }: { view: GithubToolView }): JSX.Element {
  return (
    <>
      <Band first>
        <Hits call={view.call} />
      </Band>
    </>
  );
}
