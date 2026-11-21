import { T, useAdwaita } from "adwaita-gpuix";
import type { JSX } from "react";

import { PAGE_INSET } from "../lib/ui/transcriptLayout";
import { mutedText, paneRuleInk } from "../lib/ui/theme";
import { HAIRLINE, lineBox } from "../lib/ui/tokens";

export interface DaySeparatorProps {
  label: string;
}

export function DaySeparator({ label }: DaySeparatorProps): JSX.Element {
  const t = useAdwaita();

  const rule = {
    flexGrow: 1,
    flexShrink: 1,
    minWidth: 0,
    height: HAIRLINE,
    backgroundColor: paneRuleInk(t),
  };

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "row",
        alignItems: "center",

        width: "100%",
        gap: t.space.sm,
        minHeight: lineBox(t, "caption"),
        paddingLeft: PAGE_INSET,
        paddingRight: PAGE_INSET,
      }}
    >
      <div style={rule} />
      <T size="caption" color={mutedText(t)} style={{ flexShrink: 0 }}>
        {label}
      </T>
      <div style={rule} />
    </div>
  );
}
