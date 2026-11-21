import { type JSX } from "react";
import {
  Icon,
  ShortcutHints,
  T,
  groupHints,
  useAdwaita,
  type AdwaitaTheme,
} from "adwaita-gpuix";
import { type StyleDesc } from "@gpuix/react";

import { useImageViewer } from "../hooks/useImageViewer";
import { imageViewer, viewerHints } from "../lib/ui/imageViewer";
import {
  PICTURE_GROUND,
  PICTURE_HOVER,
  PICTURE_INK,
  PICTURE_INK_MUTED,
  PICTURE_KEYS,
  PICTURE_RULE,
} from "../lib/ui/theme";
import { HAIRLINE, figureGap, lineBox } from "../lib/ui/tokens";

const VIEWER_INSET = 32;

const CLOSE_BOX = 28;
const CLOSE_GLYPH = 15;

const layer = (t: AdwaitaTheme): StyleDesc => ({
  position: "absolute",
  top: 0,
  left: 0,
  width: "100%",
  height: "100%",
  display: "flex",
  flexDirection: "column",
  gap: t.space.md,
  padding: VIEWER_INSET,
  backgroundColor: PICTURE_GROUND,
  pointerEvents: "auto",
  userSelect: "none",
});

const headRow = (t: AdwaitaTheme): StyleDesc => ({
  display: "flex",
  flexDirection: "row",
  alignItems: "center",
  gap: figureGap(t),
  flexShrink: 0,
  minWidth: 0,
});

const stage: StyleDesc = {
  display: "flex",
  flexDirection: "row",
  alignItems: "center",
  justifyContent: "center",
  flexGrow: 1,
  flexBasis: 0,
  minHeight: 0,
  minWidth: 0,
  width: "100%",
};

const captionRule: StyleDesc = {
  height: HAIRLINE,
  alignSelf: "stretch",
  flexShrink: 0,
  backgroundColor: PICTURE_RULE,
  pointerEvents: "none",
};

const captionRow = (t: AdwaitaTheme): StyleDesc => ({
  display: "flex",
  flexDirection: "row",
  alignItems: "center",
  gap: t.space.lg,
  flexShrink: 0,
  minWidth: 0,
});

const closeBox: StyleDesc = {
  display: "flex",
  flexDirection: "row",
  alignItems: "center",
  justifyContent: "center",
  width: CLOSE_BOX,
  height: CLOSE_BOX,
  flexShrink: 0,
  borderRadius: CLOSE_BOX / 2,
  cursor: "pointer",
  hover: { backgroundColor: PICTURE_HOVER },
};

export function ImageViewer(): JSX.Element | null {
  const t = useAdwaita();
  const view = useImageViewer();
  if (view === null) return null;
  const picture = view.pictures[view.active];
  if (picture === undefined) return null;

  const walking = view.pictures.length > 1;
  const close = (): void => imageViewer.close();

  return (
    <div style={layer(t)} onClick={close}>
      <div style={headRow(t)}>
        <T
          size="caption"
          color={PICTURE_INK}
          style={{
            fontFamily: t.type.fontFamilyMono,
            lineHeight: lineBox(t, "caption"),
            minWidth: 0,
            flexShrink: 1,
            whiteSpace: "nowrap",
            textOverflow: "ellipsis",
          }}
        >
          {picture.title}
        </T>
        {walking ? (
          <T size="caption" color={PICTURE_INK_MUTED}>
            {`${String(view.active + 1)} / ${String(view.pictures.length)}`}
          </T>
        ) : null}
        <div style={{ flexGrow: 1, flexBasis: 0, minWidth: 0 }} />
        <div style={closeBox} onClick={close}>
          <Icon name="close" size={CLOSE_GLYPH} color={PICTURE_INK} />
        </div>
      </div>

      <div style={stage}>
        <img
          src={picture.src}
          alt={picture.title}
          objectFit="contain"
          style={{
            width: "100%",
            height: "100%",
            borderWidth: 0,
            backgroundColor: "transparent",
          }}
        />
      </div>

      <div style={captionRule} />
      <div style={captionRow(t)}>
        {picture.detail === "" ? null : (
          <T
            size="caption"
            color={PICTURE_INK_MUTED}
            style={{
              lineHeight: lineBox(t, "caption"),
              minWidth: 0,
              flexShrink: 1,
              textOverflow: "ellipsis",
              whiteSpace: "nowrap",
            }}
          >
            {picture.detail}
          </T>
        )}
        <div style={{ flexGrow: 1, flexBasis: 0, minWidth: 0 }} />
        <ShortcutHints
          groups={groupHints(viewerHints(walking))}
          colors={PICTURE_KEYS}
          labelColor={PICTURE_INK_MUTED}
          style={{ flexShrink: 0 }}
        />
      </div>
    </div>
  );
}
