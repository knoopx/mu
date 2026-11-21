import { useAdwaita } from "adwaita-gpuix";
import type { JSX, ReactNode } from "react";
import type { StyleDesc } from "@gpuix/react";

import { toolBand, type ToolBandTone } from "../lib/ui/transcriptLayout";

export interface ToolBandProps {
  children: ReactNode;

  tone?: ToolBandTone;

  style?: Partial<StyleDesc>;
}

export function ToolBand({
  children,
  tone = "answer",
  style,
}: ToolBandProps): JSX.Element {
  const t = useAdwaita();
  return <div style={{ ...toolBand(t, tone), ...style }}>{children}</div>;
}
