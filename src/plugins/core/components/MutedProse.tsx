import { memo, useMemo } from "react";
import { useAdwaita } from "adwaita-gpuix";
import type { JSX } from "react";
import type { GpuixTheme, StyleDesc } from "@gpuix/react";

import { Markdown } from "./Markdown";
import { buildNativeTheme, mutedText } from "../lib/ui/theme";
import { proseMeasure } from "../lib/ui/tokens";

export const MutedProse = memo(function MutedProse({
  source,
}: {
  source: string;
}): JSX.Element {
  const t = useAdwaita();

  const theme: GpuixTheme = useMemo(
    () => ({ ...buildNativeTheme(t), text: mutedText(t) }),
    [t],
  );
  const style: StyleDesc = useMemo(
    () => ({
      padding: 0,
      flexShrink: 1,
      minWidth: 0,
      maxWidth: proseMeasure(t),
    }),
    [t],
  );

  return <Markdown source={source} theme={theme} style={style} />;
});
