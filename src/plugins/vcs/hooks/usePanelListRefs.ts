import { useMemo, useRef } from "react";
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

  // One set for one panel, as usePanelListRefs is asked per panel and its
  // scroller is built off the renderer: a fresh one per paint wakes the panel
  // holding it, and a panel woken per paint moves the map usePanelStates holds.
  return useMemo(
    () => ({
      stackListRef,
      fileListRef,
      diffRef,
      scrollDiff: makeDiffScroller(diffRef, renderer),
    }),
    [renderer],
  );
}
