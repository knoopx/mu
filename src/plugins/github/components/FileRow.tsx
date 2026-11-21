import type { JSX } from "react";

import { Band, Code } from "./chrome";
import { fileBodyLines } from "../lib/format";
import type { GithubToolView } from "../lib/toolView";

export function FileRow({
  view,
}: {
  view: GithubToolView;
}): JSX.Element | null {
  const lines = fileBodyLines(view.body);
  if (lines.length === 0) return null;
  return (
    <Band first>
      <Code path={view.call.path} lines={lines} />
    </Band>
  );
}
