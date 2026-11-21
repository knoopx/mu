import type { Geometry, Shape } from "@oh-my-pi/snapcompact";

import type { Snapcompact } from "./load";
import type { SnapcompactShape } from "../types";

export interface ReaderModel {
  readonly api: string;
  readonly id: string;
  readonly provider: string;
  readonly baseUrl?: string;
  readonly reasoning?: boolean;
  readonly input?: readonly string[];
}

type PackageModel = Parameters<Snapcompact["readerIncludesThinking"]>[0];
type PackageShapeTarget = NonNullable<
  Parameters<Snapcompact["resolveShape"]>[0]
>;

const asPackageModel = (model: ReaderModel): PackageModel =>
  model as unknown as PackageModel;

const asShapeTarget = (model: ReaderModel): PackageShapeTarget =>
  model as unknown as PackageShapeTarget;

export const readerLabel = (model: ReaderModel): string =>
  `${model.provider}/${model.id}`;

export const readerSeesImages = (model: ReaderModel): boolean =>
  model.input?.includes("image") === true;

export function readerTakesThinking(
  snap: Snapcompact,
  model: ReaderModel,
): boolean {
  return snap.readerIncludesThinking(asPackageModel(model));
}

export function readerShape(
  snap: Snapcompact,
  model: ReaderModel,
  variant: string | null,
): Shape {
  const wanted =
    variant !== null && snap.isShapeVariantName(variant) ? variant : "auto";
  return snap.resolveShape(asShapeTarget(model), wanted);
}

export function frameCeiling(
  snap: Snapcompact,
  model: ReaderModel,
  maxFrames: number,
): number {
  return Math.max(
    1,
    Math.min(maxFrames, snap.providerFrameBudget(asPackageModel(model))),
  );
}

export const replayBytesCeiling = (
  snap: Snapcompact,
  model: ReaderModel,
): number => snap.frameDataBytesBudget(asPackageModel(model));

export const shapeGeometry = (snap: Snapcompact, shape: Shape): Geometry =>
  snap.geometry(shape);

export function shapeLabel(
  shape: Shape,
  geometry: Geometry,
  frames: readonly { font?: Shape["font"]; cols: number; rows: number }[],
): SnapcompactShape {
  const first = frames[0];
  return {
    font: first?.font ?? shape.font,
    cell: `${shape.cellWidth}x${shape.cellHeight}`,
    frameSize: shape.frameSize,
    variant: shape.variant,
    cols: first?.cols ?? geometry.cols,
    rows: first?.rows ?? geometry.rows,
  };
}
