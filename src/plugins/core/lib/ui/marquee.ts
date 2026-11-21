export const MARQUEE_SPEED = 40;

export const MARQUEE_HOLD_MS = 1200;

export const MARQUEE_MIN_SECONDS = 0.4;

export const marqueeOverflow = (
  contentWidth: number,
  viewportWidth: number,
): number => Math.max(0, Math.ceil(contentWidth - viewportWidth));

export const marqueeTravelSeconds = (
  overflow: number,
  speed: number = MARQUEE_SPEED,
): number => {
  if (overflow <= 0) return 0;
  return Math.max(MARQUEE_MIN_SECONDS, overflow / speed);
};
