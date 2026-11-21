import { Icon, T, useAdwaita, type IconName } from "adwaita-gpuix";
import type { JSX } from "react";

import { STATE_GLYPH } from "../lib/ui/tokens";
import { toolLine, toolMark, toolText } from "../lib/ui/toolRows";

export interface ToolStateLineProps {
  icon: IconName;
  text: string;
  color: string;
}

export function ToolStateLine({
  icon,
  text,
  color,
}: ToolStateLineProps): JSX.Element {
  const t = useAdwaita();
  return (
    <div style={toolLine(t)}>
      <Icon name={icon} size={STATE_GLYPH} color={color} style={toolMark} />
      <T size="caption" color={color} style={toolText(t)}>
        {text}
      </T>
    </div>
  );
}
