import {
  convertToLlm,
  type SessionBeforeCompactEvent,
} from "@earendil-works/pi-coding-agent";

import { ARCHIVE_KEY } from "../constants";
import type {
  SnapcompactArchive,
  SnapcompactConfig,
  SnapcompactDetails,
  SnapcompactPass,
} from "../types";
import type { Snapcompact } from "./load";
import {
  frameCeiling,
  readerLabel,
  readerShape,
  readerTakesThinking,
  shapeGeometry,
  shapeLabel,
  type ReaderModel,
} from "./reader";

type PiPreparation = SessionBeforeCompactEvent["preparation"];

type PackagePreparation = Parameters<Snapcompact["compact"]>[0];
type PackageOptions = NonNullable<Parameters<Snapcompact["compact"]>[1]>;

export interface SnapcompactPlan {
  readonly summary: string;
  readonly firstKeptEntryId: string;
  readonly tokensBefore: number;
  readonly details: SnapcompactDetails;

  readonly pass: SnapcompactPass;
}

export interface SnapcompactPlanOptions {
  readonly model: ReaderModel;
  readonly config: SnapcompactConfig;

  readonly previous?: SnapcompactDetails;
}

export async function planSnapcompact(
  snap: Snapcompact,
  preparation: PiPreparation,
  options: SnapcompactPlanOptions,
): Promise<SnapcompactPlan | undefined> {
  const { model, config, previous } = options;
  const shape = readerShape(snap, model, config.shapeVariant);
  const geometry = shapeGeometry(snap, shape);

  const fileOps = {
    read: new Set(preparation.fileOps.read),
    written: new Set(preparation.fileOps.written),
    edited: new Set(preparation.fileOps.edited),
  };
  if (previous !== undefined) {
    for (const path of previous.readFiles) fileOps.read.add(path);
    for (const path of previous.modifiedFiles) fileOps.edited.add(path);
  }

  const result = await snap.compact(
    {
      firstKeptEntryId: preparation.firstKeptEntryId,
      messagesToSummarize: preparation.messagesToSummarize,
      turnPrefixMessages: preparation.turnPrefixMessages,
      tokensBefore: preparation.tokensBefore,
      previousSummary: preparation.previousSummary,
      ...(previous === undefined
        ? {}
        : { previousPreserveData: { [ARCHIVE_KEY]: previous[ARCHIVE_KEY] } }),
      fileOps,
    } as unknown as PackagePreparation,
    {
      model,
      ...(config.shapeVariant !== null &&
      snap.isShapeVariantName(config.shapeVariant)
        ? { shape }
        : {}),
      maxFrames: frameCeiling(snap, model, config.maxFrames),
      convertToLlm,
      includeThinking: readerTakesThinking(snap, model),
    } as PackageOptions,
  );

  const archive = result.preserveData?.[ARCHIVE_KEY] as
    | SnapcompactArchive
    | undefined;
  if (archive === undefined) return undefined;

  const frames = archive.frames;
  const reader = readerLabel(model);
  const pass: SnapcompactPass = {
    reader,
    shape: shapeLabel(shape, geometry, frames),
    frames: frames.length,
    chars: archive.totalChars,
    dropped: archive.truncatedChars,
  };
  return {
    summary: result.summary,
    firstKeptEntryId: result.firstKeptEntryId,
    tokensBefore: result.tokensBefore,
    pass,
    details: {
      readFiles: result.details?.readFiles ?? [],
      modifiedFiles: result.details?.modifiedFiles ?? [],
      [ARCHIVE_KEY]: archive,
      reader,
      shape: pass.shape,
      frames: pass.frames,
      chars: pass.chars,
      dropped: pass.dropped,
    },
  };
}
