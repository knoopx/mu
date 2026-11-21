import type { SnapcompactDetails, SnapcompactPass } from "../types";

// The note is rebuilt for every pass row in the log, on every repaint of it.
const GROUPS = new Intl.NumberFormat();

const thousands = (value: number): string => GROUPS.format(value);

function passNote(pass: SnapcompactPass): string {
  const dropped =
    pass.dropped > 0 ? `, ${thousands(pass.dropped)} chars dropped` : "";

  if (pass.frames === 0)
    return `Context compacted · history archived as text (${thousands(pass.chars)} chars${dropped})`;
  const pages =
    pass.frames === 1 ? "1 bitmap page" : `${pass.frames} bitmap pages`;
  const setting = `${pass.shape.font} ${pass.shape.cell} · ${pass.shape.cols}×${pass.shape.rows}`;
  return `Context compacted · ${pages} of archived history (${thousands(pass.chars)} chars, ${setting}${dropped})`;
}

export const detailsNote = (details: SnapcompactDetails): string =>
  passNote({
    reader: details.reader,
    shape: details.shape,
    frames: details.frames,
    chars: details.chars,
    dropped: details.dropped,
  });
