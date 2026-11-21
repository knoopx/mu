import type { JSX } from "react";
import { T, useAdwaita } from "adwaita-gpuix";
import { mutedText } from "../../core/lib/ui/theme";

export function PaneCaption({ text }: { text: string }): JSX.Element {
  const t = useAdwaita();
  return (
    <T size="caption" color={mutedText(t)}>
      {text}
    </T>
  );
}
