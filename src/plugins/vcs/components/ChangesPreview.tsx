import { useMemo, type JSX } from "react";
import type { PublicInstance } from "@gpuix/react";
import { formatSize } from "@earendil-works/pi-coding-agent";
import {
  DiffPanel,
  T,
  diffRowsOf,
  useAdwaita,
  type AdwaitaTheme,
  type FileChange,
  type TabularSides,
} from "adwaita-gpuix";
import { mutedText, patchHeaderFill } from "../../core/lib/ui/theme";
import { emphasisWeight, figureGap } from "../../core/lib/ui/tokens";
import { paneGap, panelGap } from "../../core/lib/composer/chrome";
import type { StyleDesc } from "@gpuix/react";
import { useDiffTokens } from "../../core/hooks/useDiffTokens";
import { ZoomImage } from "../../core/components/ZoomImage";
import type { ViewerPicture } from "../../core/lib/ui/imageViewer";
import { filePreviewOf } from "../lib/preview";
import { PaneCaption } from "./PaneCaption";
import type { ChangeImage } from "../hooks/useChangeFiles";

type FileStatus = FileChange["status"];

function PreviewNote({ text }: { text: string }): JSX.Element {
  return (
    <div
      style={{
        display: "flex",
        flexGrow: 1,
        minHeight: 0,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <PaneCaption text={text} />
    </div>
  );
}

function tileStyle(t: AdwaitaTheme): StyleDesc {
  return {
    display: "flex",
    flexDirection: "column",
    gap: panelGap(t),
    flexGrow: 1,
    flexBasis: 0,
    minHeight: 0,
    minWidth: 0,
  };
}

const PICTURE_BADGE = 24;

interface ChangeSide {
  label: string;
  src: string;
  bytes: number;
  picture: ViewerPicture;
}

function sideOf(
  path: string,
  label: string,
  src: string,
  bytes: number,
): ChangeSide {
  return {
    label,
    src,
    bytes,
    picture: { src, title: path, detail: `${label} · ${formatSize(bytes)}` },
  };
}

function ImageTile({
  side,
  group,
  at,
}: {
  side: ChangeSide;
  group: readonly ViewerPicture[];
  at: number;
}): JSX.Element {
  const t = useAdwaita();
  return (
    <div style={tileStyle(t)}>
      <div
        style={{
          display: "flex",
          flexDirection: "row",
          gap: figureGap(t),
          flexShrink: 0,
        }}
      >
        <T size="caption" weight={emphasisWeight(t)} color={mutedText(t)}>
          {side.label}
        </T>
        {side.bytes > 0 ? (
          <T size="caption" color={mutedText(t)}>
            {formatSize(side.bytes)}
          </T>
        ) : null}
      </div>
      {side.src === "" ? (
        <PreviewNote text="no picture on this side" />
      ) : (
        <ZoomImage
          src={side.src}
          title={side.picture.title}
          detail={side.picture.detail}
          group={group}
          at={at}
          box={{ width: "100%", flexGrow: 1, minHeight: 0 }}
          badge={PICTURE_BADGE}
        />
      )}
    </div>
  );
}

function ImageSides({
  image,
  status,
}: {
  image: ChangeImage;
  status: FileStatus | "";
}): JSX.Element {
  const t = useAdwaita();

  const sides: ChangeSide[] = [
    ...(status !== "A"
      ? [sideOf(image.path, "before", image.before, image.beforeBytes)]
      : []),
    ...(status !== "D"
      ? [sideOf(image.path, "after", image.after, image.afterBytes)]
      : []),
  ];
  const group = sides.map((side) => side.picture);

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "row",
        gap: paneGap(t),
        flexGrow: 1,
        minHeight: 0,
        minWidth: 0,
      }}
    >
      {sides.map((side, i) => (
        <ImageTile key={side.label} side={side} group={group} at={i} />
      ))}
    </div>
  );
}

function TextDiff({
  patch,
  diffRef,
}: {
  patch: string;

  diffRef: { current: PublicInstance | null };
}): JSX.Element {
  const t = useAdwaita();
  const rows = useMemo(() => diffRowsOf(patch), [patch]);
  const tokenize = useDiffTokens(rows);
  return (
    <DiffPanel
      patch={patch}
      rows={rows}
      tokenize={tokenize}
      headerFill={patchHeaderFill(t)}
      diffRef={diffRef}
      fileHeader={false}
    />
  );
}

function TableDiff({
  path,
  patch,
  tabular,
  diffRef,
}: {
  path: string;

  patch: string;

  tabular: TabularSides;

  diffRef: { current: PublicInstance | null };
}): JSX.Element {
  return (
    <DiffPanel patch={patch} tabular={tabular} diffRef={diffRef} name={path} />
  );
}

export function ChangesPreview({
  path,
  status,
  patch,
  image,
  diffRef,
}: {
  path: string;

  status: FileStatus | "";

  patch: string;

  image: ChangeImage | null;

  diffRef: { current: PublicInstance | null };
}): JSX.Element {
  const preview = useMemo(() => filePreviewOf(path, patch), [path, patch]);

  if (preview.kind === "image") {
    if (image === null || image.path !== path)
      return <PreviewNote text="No picture to show for this file" />;
    if (image.loading) return <PreviewNote text="Reading this picture…" />;
    if (image.before === "" && image.after === "")
      return <PreviewNote text="No picture to show for this file" />;
    return <ImageSides image={image} status={status} />;
  }

  if (preview.kind === "binary")
    return <PreviewNote text="A binary file: no lines to diff" />;

  if (preview.kind === "none")
    return <PreviewNote text="No diff for this file" />;

  if (preview.kind === "tabular" && preview.tabular !== null)
    return (
      <TableDiff
        path={path}
        patch={patch}
        tabular={preview.tabular}
        diffRef={diffRef}
      />
    );

  return <TextDiff patch={patch} diffRef={diffRef} />;
}
