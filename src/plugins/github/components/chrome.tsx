import type { JSX } from "react";
import { useAdwaita } from "adwaita-gpuix";

import { Markdown } from "../../core/components/Markdown";
import {
  previewLineHeight,
  toolBand,
} from "../../core/lib/ui/transcriptLayout";
import { buildNativeTheme } from "../../core/lib/ui/theme";
import { MAX_OUTPUT_LINES } from "../../core/lib/ui/toolOutputMode";

export function Band({
  children,
  first = false,
}: {
  children: (JSX.Element | null)[] | JSX.Element | null;
  first?: boolean;
}): JSX.Element | null {
  const t = useAdwaita();
  const parts = (Array.isArray(children) ? children : [children]).filter(
    (part) => part !== null && part !== undefined,
  );
  if (parts.length === 0) return null;
  return (
    <div
      style={{
        ...toolBand(t),
        gap: t.space.sm,
        marginTop: first ? 0 : t.space.sm,
        flexShrink: 0,
      }}
    >
      {parts}
    </div>
  );
}

export function Prose({ source }: { source: string }): JSX.Element | null {
  const text = source.trim();
  if (text === "") return null;
  return (
    <Markdown
      source={text}
      style={{ padding: 0, flexShrink: 1, minWidth: 0 }}
    />
  );
}

export function Code({
  path,
  lines,
}: {
  path: string;
  lines: string[];
}): JSX.Element {
  const t = useAdwaita();
  const lineHeight = previewLineHeight(t);

  return (
    <code
      code={lines.join("\n")}
      path={path}
      theme={buildNativeTheme(t)}
      style={{
        maxHeight: MAX_OUTPUT_LINES * lineHeight,
        overflow: "hidden",
        flexShrink: 0,
        minWidth: 0,
        fontSize: t.type.caption,
        lineHeight,
        fontFamily: t.type.fontFamilyMono,
        color: t.color.text.primary,
      }}
    />
  );
}
