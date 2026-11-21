import { T, useAdwaita } from "adwaita-gpuix";
import type { JSX } from "react";
import type { StyleDesc } from "@gpuix/react";

import { toolLine, toolLineFlush, toolText } from "../lib/ui/toolRows";

export interface ToolCaptionLineProps {
  text: string;
  color: string;
  weight?: string | number;

  flush?: boolean;

  style?: Partial<StyleDesc>;
}

export function ToolCaptionLine({
  text,
  color,
  weight,
  flush = false,
  style,
}: ToolCaptionLineProps): JSX.Element {
  const t = useAdwaita();
  return (
    <div style={{ ...(flush ? toolLineFlush(t) : toolLine(t)), ...style }}>
      <T size="caption" weight={weight} color={color} style={toolText(t)}>
        {text}
      </T>
    </div>
  );
}
