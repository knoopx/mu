import { useState, type JSX } from "react";
import { Icon, useAdwaita, type AdwaitaTheme } from "adwaita-gpuix";
import type { StyleDesc } from "@gpuix/react";

import {
  viewPicture,
  viewPictures,
  type ViewerPicture,
} from "../lib/ui/imageViewer";

const BADGE_GLYPH_RATIO = 0.6;

const wrapper = (t: AdwaitaTheme, style: StyleDesc): StyleDesc => ({
  position: "relative",
  display: "flex",
  flexDirection: "column",
  overflow: "hidden",
  borderRadius: t.radius.sm,
  cursor: "pointer",
  ...style,
});

// The corner is cut into the picture as well as the box around it. A rounded box
// does not always clip what stands in it, and a square picture poking out of a
// rounded box reads as a drawing error rather than as a picture with a corner.
const fillOf = (corner: number): StyleDesc => ({
  width: "100%",
  height: "100%",
  borderWidth: 0,
  borderRadius: corner,
});

const badgeStyle = (t: AdwaitaTheme, size: number): StyleDesc => ({
  position: "absolute",
  top: t.space.xs,
  right: t.space.xs,
  width: size,
  height: size,
  borderRadius: size / 2,
  display: "flex",
  flexDirection: "row",
  alignItems: "center",
  justifyContent: "center",
  backgroundColor: t.color.accent.base,
  pointerEvents: "none",
});

export interface ZoomImageProps {
  src: string;

  title: string;

  detail: string;

  group?: readonly ViewerPicture[];

  at?: number;

  box?: StyleDesc;

  objectFit?: "contain" | "cover";

  badge?: number;

  // The corner of the picture, and of the box it stands in. The theme's small
  // radius when nothing is said.
  radius?: number;
}

export function ZoomImage({
  src,
  title,
  detail,
  group,
  at = 0,
  box = {},
  objectFit = "contain",
  badge = 0,
  radius = 0,
}: ZoomImageProps): JSX.Element {
  const t = useAdwaita();
  const corner = radius > 0 ? radius : t.radius.sm;
  const [hover, setHover] = useState(false);

  const open = (): void => {
    if (group !== undefined && group.length > 1) viewPictures(group, at);
    else viewPicture({ src, title, detail });
  };

  return (
    <div
      style={wrapper(t, { borderRadius: corner, ...box })}
      onClick={open}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
    >
      <img src={src} alt={title} objectFit={objectFit} style={fillOf(corner)} />
      {hover === true && badge > 0 ? (
        <div style={badgeStyle(t, badge)}>
          <Icon
            name="search"
            size={Math.round(badge * BADGE_GLYPH_RATIO)}
            color={t.color.accent.fg}
          />
        </div>
      ) : null}
    </div>
  );
}
