import type { JSX } from "react";
import type { StyleDesc } from "@gpuix/react";
import { PaneCaption } from "./PaneCaption";

export function PaneEmpty({
  text,
  style,
}: {
  text: string;
  style: StyleDesc;
}): JSX.Element {
  return (
    <div style={style}>
      <PaneCaption text={text} />
    </div>
  );
}
