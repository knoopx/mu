export function bounded(
  limit: number | undefined,
  fallback: number,
  max: number,
  min = 1,
): number {
  if (limit === undefined || !Number.isFinite(limit)) return fallback;
  return Math.min(max, Math.max(min, Math.floor(limit)));
}
