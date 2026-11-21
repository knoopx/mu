import { useEffect, useState, type JSX } from "react";
import { toneColor, useAdwaita } from "adwaita-gpuix";
import type { StyleDesc } from "@gpuix/react";

import { STATE_GLYPH } from "../lib/ui/tokens";

const PI_FRAMES = ["⠋", "⠙", "⠹", "⠸", "⠼", "⠴", "⠦", "⠧", "⠇", "⠏"] as const;

const FRAME_MS = 80;

export interface StateSpinnerProps {
  style?: Partial<StyleDesc>;
}

export function StateSpinner({ style }: StateSpinnerProps): JSX.Element {
  const t = useAdwaita();
  const [frame, setFrame] = useState(0);

  useEffect(() => {
    const turn = setInterval(
      () => setFrame((f) => (f + 1) % PI_FRAMES.length),
      FRAME_MS,
    );
    return () => clearInterval(turn);
  }, []);

  const box: StyleDesc = {
    display: "flex",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    width: STATE_GLYPH,
    height: STATE_GLYPH,
    flexShrink: 0,
    pointerEvents: "none",
    ...style,
  };

  const cell: StyleDesc = {
    fontSize: STATE_GLYPH,
    lineHeight: 1,
    fontFamily: t.type.fontFamilyMono,
    color: toneColor(t, "accent"),
    whiteSpace: "nowrap",
    userSelect: "none",
    flexShrink: 0,
  };

  return (
    <div style={box}>
      <text style={cell}>{PI_FRAMES[frame % PI_FRAMES.length]}</text>
    </div>
  );
}
