import type { JSX } from "react";
import { Icon, T, useAdwaita } from "adwaita-gpuix";

import { rowChip } from "../../core/lib/ui/chips";
import { bookmarkInk } from "../../core/lib/ui/theme";
import { toolEllipsis } from "../../core/lib/ui/toolRows";
import { glyphForText } from "../../core/lib/ui/tokens";

export function BookmarkChip({ name }: { name: string }): JSX.Element {
  const t = useAdwaita();
  return (
    <div style={rowChip(t)}>
      <Icon
        name="bookmark"
        size={glyphForText(t.type.caption)}
        color={bookmarkInk(t)}
        style={{ flexShrink: 0 }}
      />
      <T
        size="caption"
        color={t.color.text.primary}
        style={{ fontFamily: t.type.fontFamilyMono, ...toolEllipsis }}
      >
        {name}
      </T>
    </div>
  );
}
