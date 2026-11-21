import { ARCHIVE_MESSAGE_TYPE } from "../constants";
import type {
  ArchiveBlock,
  CustomContextMessage,
  SnapcompactDetails,
} from "../types";
import { archiveOf } from "./archive";
import type { Snapcompact } from "./load";
import {
  readerSeesImages,
  readerTakesThinking,
  replayBytesCeiling,
  type ReaderModel,
} from "./reader";

const ARCHIVE_LEAD =
  "Earlier conversation was archived rather than summarised: the guide below says how to read it, then the archive follows — the oldest and newest turns as text, the middle as pages of that same text printed small.\n\n";

export type SnapcompactReplay = readonly ArchiveBlock[];

export function replayArchive(
  snap: Snapcompact,
  details: SnapcompactDetails,
  summary: string,
  model: ReaderModel,
): SnapcompactReplay {
  const includeThinking = readerTakesThinking(snap, model);
  let guide = summary;
  let archive = archiveOf(details);
  if (!readerSeesImages(model)) {
    const textOnly = snap.viewWithoutFrames(summary, archive, {
      includeThinking,
    });
    guide = textOnly.summary;
    archive = textOnly.archive;
  }
  const blocks = snap.historyBlocks(archive, {
    maxFrameDataBytes: replayBytesCeiling(snap, model),
  });
  return [
    { type: "text", text: `${ARCHIVE_LEAD}${guide}` },
    ...(blocks as unknown as ArchiveBlock[]),
  ];
}

export function archiveMessage(
  replay: SnapcompactReplay,
  timestamp: number,
): CustomContextMessage {
  return {
    role: "custom",
    customType: ARCHIVE_MESSAGE_TYPE,
    content: [...replay],
    display: false,
    timestamp,
  };
}
