import { isRenderableImage } from "adwaita-gpuix";
import type { ToolTranscriptItem } from "../agent/transcriptState";

/**
 * A script shows a picture with `image()`, and the answer then carries an image
 * block next to the text line naming the file pi saved its bytes to. The row
 * paints the block, because the path alone is a name and not the thing: the
 * person cannot judge a picture from the line that names it.
 */
const SAVED_PICTURE = /^\[Image saved to (\S+) \(/;

function savedPathOf(text: string): string {
  for (const line of text.split("\n")) {
    const found = SAVED_PICTURE.exec(line.trim());
    if (found !== null) return found[1] ?? "";
  }
  return "";
}

export interface CodemodePicture {
  src: string;

  mimeType: string;

  bytes: number;

  title: string;
}

export function codemodePictureOf(
  item: ToolTranscriptItem,
  answer: string,
): CodemodePicture | null {
  const image = item.image;
  if (image === undefined) return null;
  if (!isRenderableImage(image.src, image.mimeType)) return null;

  const path = savedPathOf(answer);
  return {
    src: image.src,
    mimeType: image.mimeType,
    bytes: image.bytes,
    title: path === "" ? image.mimeType : path,
  };
}
