// A tally of how often each name of a small closed set turns up — the roles of
// the sites one file holds, the ends of the links one page carries. Two things
// are asked of such a tally: what it holds, and how many ends it adds up.

// What the tally holds, spelled in the order the domain lists its kinds, and
// counted only when a kind turns up more than once: `read×4 type`. A kind the
// order does not list stands after the ones it does.
export const countNoteOf = (
  counts: ReadonlyMap<string, number>,
  order: readonly string[],
): string =>
  [...counts.entries()]
    .sort(
      (left, right) =>
        order.indexOf(left[0]) - order.indexOf(right[0]) || right[1] - left[1],
    )
    .map(([name, count]) => (count === 1 ? name : `${name}×${String(count)}`))
    .join(" ");

// A link joining two named things, whatever else the domain hangs off it.
export interface LinkEnds {
  from: string;
  to: string;

  dangling: boolean;
}

// How many links each name stands at, counting both ends of a link that
// resolves. A dangling end names a thing nothing holds, so it counts nowhere.
export const endpointCountsOf = (
  links: readonly LinkEnds[],
): Map<string, number> => {
  const counts = new Map<string, number>();

  for (const link of links) {
    if (link.dangling) continue;
    counts.set(link.from, (counts.get(link.from) ?? 0) + 1);
    counts.set(link.to, (counts.get(link.to) ?? 0) + 1);
  }

  return counts;
};
