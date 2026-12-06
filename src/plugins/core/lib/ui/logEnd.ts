import type { NativeRenderer } from "@gpuix/native/host";
import type { PublicInstance } from "@gpuix/react";

/** How far below the page's bottom edge the log's end may hang and still count. */
export const END_SLACK = 2;

export interface Box {
  y: number;
  height: number;
}

/**
 * Whether the log stands at its end, read off where its rows are painted.
 *
 * The page's own box and the box of the probe standing after the log's last row
 * answer it on their own, at any scroll offset: the log ends there once the
 * probe no longer hangs below the page's bottom edge. The probe is painted only
 * while it is inside the page, so a log whose last row runs past the bottom
 * edge, or a log scrolled anywhere above its end, answers no.
 */
export function logStandsAtEnd(
  renderer: NativeRenderer,
  page: { current: PublicInstance | null },
  tail: { current: PublicInstance | null },
  slack = END_SLACK,
): boolean {
  // Until both boxes exist there is no offset to read: the log opens at its end
  // and stands there until the page says otherwise.
  const pageId = page.current?.id;
  const tailId = tail.current?.id;
  if (pageId === undefined || tailId === undefined) return true;

  // Both figures are round trips to the thread that draws, and a thread too busy
  // to answer says nothing rather than throwing: a throw here would land on the
  // thread that draws, and a box that cannot be read is no answer at all.
  const pageBox = boundsOf(renderer, pageId);
  if (pageBox === null) return true;

  // The probe is painted only while it stands inside the page: no box means the
  // page is showing rows above it, however far.
  const tailBox = boundsOf(renderer, tailId);
  if (tailBox === null) return false;

  return tailBox.y + tailBox.height <= pageBox.y + pageBox.height + slack;
}

function boundsOf(renderer: NativeRenderer, id: number): Box | null {
  try {
    const box = renderer.getElementBounds?.(id);
    return box === null || box === undefined ? null : box;
  } catch {
    return null;
  }
}
