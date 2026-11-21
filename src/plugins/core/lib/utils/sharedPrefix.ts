// How far two walks over the same rows agree, so a walk can pick up where the
// last one stopped instead of starting over.

/**
 * The index at which two arrays of rows part.
 *
 * A log that is answering hands over a new array for every piece that arrives and
 * leaves the rows already in it standing: the array moves, the rows do not. A walk
 * that kept its last answer can therefore start again at the parting, since every
 * row above it is the row it already counted.
 */
export function sharedPrefixOf<T>(
  previous: readonly T[],
  next: readonly T[],
): number {
  const together = Math.min(previous.length, next.length);
  let at = 0;
  while (at < together && previous[at] === next[at]) at += 1;
  return at;
}
