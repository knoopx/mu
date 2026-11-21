import { useEffect, useSyncExternalStore } from "react";
import type { EventPayload } from "@gpuix/native";

import { addInputListener } from "../../../window/window";
import { imageViewer, type ViewerView } from "../lib/ui/imageViewer";

const lowerKeyOf = (event: EventPayload): string =>
  (event.key ?? "").toLowerCase();

export function useImageViewer(): ViewerView | null {
  const view = useSyncExternalStore(
    imageViewer.subscribe,
    imageViewer.getSnapshot,
    imageViewer.getSnapshot,
  );

  useEffect(
    () =>
      addInputListener((event) => {
        if (event.isHeld === true) return false;

        return imageViewer.press(lowerKeyOf(event));
      }),
    [],
  );

  return view;
}
