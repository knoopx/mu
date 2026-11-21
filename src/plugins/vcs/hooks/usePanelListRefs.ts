import { useRef } from "react";
import { makeDiffScroller } from "adwaita-gpuix";
import type { PublicInstance } from "@gpuix/react";
import type { NativeRenderer } from "@gpuix/native/host";

export interface PanelListRefs {
  stackListRef: { current: PublicInstance | null };
  fileListRef: { current: PublicInstance | null };
  diffRef: { current: PublicInstance | null };

  scrollDiff(down: boolean): void;
}

export function usePanelListRefs(renderer: NativeRenderer): PanelListRefs {
  const stackListRef = useRef<PublicInstance | null>(null);
  const fileListRef = useRef<PublicInstance | null>(null);
  const diffRef = useRef<PublicInstance | null>(null);

  return {
    stackListRef,
    fileListRef,
    diffRef,
    scrollDiff: makeDiffScroller(diffRef, renderer),
  };
}
