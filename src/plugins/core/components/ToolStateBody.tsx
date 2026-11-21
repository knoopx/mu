import { useAdwaita } from "adwaita-gpuix";
import type { JSX } from "react";

import { toolColumn } from "../lib/ui/toolRows";
import { ToolStateLine } from "./ToolStateLine";

export interface ToolFailedBodyProps {
  text: string;
}

export function ToolFailedBody({ text }: ToolFailedBodyProps): JSX.Element {
  const t = useAdwaita();
  return (
    <div style={toolColumn(t)}>
      <ToolStateLine
        icon="cancel"
        color={t.color.functional.destructive}
        text={text}
      />
    </div>
  );
}

export interface ToolRunningBodyProps {
  children?: JSX.Element;
}

export function ToolRunningBody({
  children,
}: ToolRunningBodyProps): JSX.Element {
  const t = useAdwaita();
  return <div style={toolColumn(t)}>{children}</div>;
}
