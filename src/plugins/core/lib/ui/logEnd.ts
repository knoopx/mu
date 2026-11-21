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

  const pageBox = renderer.getElementBounds?.(pageId);
  if (pageBox === null || pageBox === undefined) return true;

  // The probe is painted only while it stands inside the page: no box means the
  // page is showing rows above it, however far.
  const tailBox = renderer.getElementBounds?.(tailId);
  if (tailBox === null || tailBox === undefined) return false;

  return tailBox.y + tailBox.height <= pageBox.y + pageBox.height + slack;
}
