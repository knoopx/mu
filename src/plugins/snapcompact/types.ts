import type { ContextEvent } from "@earendil-works/pi-coding-agent";
import type { Archive, CompactionDetails, Shape } from "@oh-my-pi/snapcompact";

import { ARCHIVE_KEY } from "./constants";

export type SnapcompactArchive = Archive;

export interface SnapcompactShape {
  readonly font: Shape["font"];

  readonly cell: string;
  readonly frameSize: number;
  readonly variant: Shape["variant"];

  readonly cols: number;
  readonly rows: number;
}

export interface SnapcompactDetails extends CompactionDetails {
  readonly [ARCHIVE_KEY]: SnapcompactArchive;

  readonly reader: string;
  readonly shape: SnapcompactShape;

  readonly frames: number;
  readonly chars: number;
  readonly dropped: number;
}

export interface SnapcompactConfig {
  readonly enabled: boolean;
  readonly maxFrames: number;

  readonly shapeVariant: string | null;
}

export interface SnapcompactPass {
  readonly reader: string;
  readonly shape: SnapcompactShape;
  readonly frames: number;
  readonly chars: number;
  readonly dropped: number;
}

type ContextMessage = ContextEvent["messages"][number];

export type CustomContextMessage = Extract<ContextMessage, { role: "custom" }>;

type BlockOf<T> = T extends readonly (infer Block)[] ? Block : never;

export type ArchiveBlock = BlockOf<
  NonNullable<CustomContextMessage["content"]>
>;
