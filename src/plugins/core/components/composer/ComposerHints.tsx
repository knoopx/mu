import { type JSX } from "react";
import { KbdBindings, T, groupHints, useAdwaita } from "adwaita-gpuix";
import { mutedText } from "../../lib/ui/theme";
import type { Shortcut } from "../../lib/composer/shortcuts";

export interface ComposerHintsProps {
  hints: readonly Shortcut[];
}

const labelOf = (desc: string): string =>
  desc.charAt(0).toUpperCase() + desc.slice(1);

export function ComposerHints(props: ComposerHintsProps): JSX.Element | null {
  const t = useAdwaita();
  const groups = groupHints([...props.hints]);
  if (groups.length === 0) return null;
  return (
    <div
      style={{
        display: "flex",
        flexDirection: "row",
        alignItems: "center",
        gap: t.space.md,
        flexShrink: 0,
      }}
    >
      {groups.map((group) => (
        <div
          key={group.desc}
          style={{
            display: "flex",
            flexDirection: "row",
            alignItems: "center",
            gap: t.space.xs,
            flexShrink: 0,
          }}
        >
          <KbdBindings kbds={group.kbds} />
          <T size="micro" color={mutedText(t)}>
            {labelOf(group.desc)}
          </T>
        </div>
      ))}
    </div>
  );
}
