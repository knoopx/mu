import { type JSX } from "react";
import { Icon, T, useAdwaita, type AdwaitaTheme } from "adwaita-gpuix";
import type { StyleDesc } from "@gpuix/react";

import { rowChip } from "../lib/ui/chips";
import { elevatedShadow, figureChipHoverFill } from "../lib/ui/theme";
import { glyphForText } from "../lib/ui/tokens";
import { composerGap } from "../lib/ui/transcriptLayout";

export const JUMP_TO_LATEST = "Jump to latest message";

// The air left between the chip and the composer it stands over.
const chipAir = (t: AdwaitaTheme): number => t.space.sm;

const jumpLayer = (t: AdwaitaTheme): StyleDesc => ({
  position: "absolute",
  left: 0,
  right: 0,
  // The chip hangs down into the air above the composer instead of standing at
  // the far edge of the log, so it reads as the way to the message the reader
  // is missing and not as page furniture.
  bottom: -(composerGap(t) - chipAir(t)),
  display: "flex",
  flexDirection: "row",
  justifyContent: "center",
  pointerEvents: "none",
});

export interface JumpToLatestProps {
  onJump: () => void;
}

/**
 * The way back to the log's end for a reader who scrolled up by hand.
 *
 * It hangs over the bottom edge of the log, down to the composer, so it stands
 * over that composer without taking any of the page's height, and the layer
 * holding it passes the wheel through to the log while the chip takes the click.
 */
export function JumpToLatest(props: JumpToLatestProps): JSX.Element {
  const t = useAdwaita();
  return (
    <div style={jumpLayer(t)}>
      <div
        style={{
          ...rowChip(t),
          hover: { backgroundColor: figureChipHoverFill(t) },
          boxShadow: elevatedShadow(),
          cursor: "pointer",
          pointerEvents: "auto",
        }}
        onClick={props.onJump}
      >
        <Icon
          name="arrow-downward"
          size={glyphForText(t.type.caption)}
          color={t.color.text.primary}
          style={{ flexShrink: 0 }}
        />
        <T size="caption" color={t.color.text.primary}>
          {JUMP_TO_LATEST}
        </T>
      </div>
    </div>
  );
}
