import { OutputBox, useAdwaita } from "adwaita-gpuix";
import type { StyleDesc } from "@gpuix/react";
import { memo, type JSX } from "react";

import { Markdown } from "./Markdown";
import { buildNativeTheme } from "../lib/ui/theme";
import { toolToneColor } from "../lib/ui/toolRowPaint";
import type { OutputMode } from "../lib/ui/toolOutputMode";

export interface PrintedOutputProps {
  text: string;

  mode: OutputMode;

  failure?: boolean;
}

const proseStyle: StyleDesc = { padding: 0, flexShrink: 1, minWidth: 0 };

export const PrintedOutput = memo(function PrintedOutput({
  text,
  mode,
  failure = false,
}: PrintedOutputProps): JSX.Element {
  const t = useAdwaita();

  if (mode === "code")
    return (
      <OutputBox
        text={text}
        padding={0}
        {...(failure ? { color: toolToneColor(t, "bad") } : {})}
        style={{ backgroundColor: "transparent", flexShrink: 1 }}
      />
    );

  return (
    <Markdown source={text} theme={buildNativeTheme(t)} style={proseStyle} />
  );
});
