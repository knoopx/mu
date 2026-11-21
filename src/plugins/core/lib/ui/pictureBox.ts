import type { AdwaitaTheme } from "adwaita-gpuix";

import { PAGE_INSET } from "./transcriptLayout";

export interface PictureBoxBudget {
  floorWidth: number;

  maxHeight: number;

  upscale: number;
}

export interface PictureFit {
  w: number;
  h: number;

  scale: number;
}

export function picturePageOf(
  windowWidth: number | undefined,
  t: AdwaitaTheme,
  floorWidth: number,
): number {
  if (windowWidth === undefined) return floorWidth;

  return Math.max(floorWidth, windowWidth - PAGE_INSET * 2 - t.space.sm * 2);
}

export function pictureFitOf(
  width: number,
  height: number,
  box: PictureBoxBudget,
  page: number,
): PictureFit {
  if (width <= 0 || height <= 0) return { w: 0, h: 0, scale: 1 };
  const scale = Math.min(page / width, box.maxHeight / height, box.upscale);

  return {
    w: Math.round(width * scale),
    h: Math.round(height * scale),
    scale,
  };
}
