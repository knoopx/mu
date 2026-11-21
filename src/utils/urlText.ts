export function hostOf(url: string): string {
  try {
    const host = new URL(url).hostname.toLowerCase();
    return host.startsWith("www.") ? host.slice(4) : host;
  } catch {
    return "";
  }
}

const SCHEME = /^[a-z][a-z0-9+.-]*:\/\//i;

const QUERY_OR_FRAGMENT = /^[?#]/;

export function urlLabel(
  url: string,
  room: number = Number.MAX_SAFE_INTEGER,
): string {
  const bare = url.trim().replace(SCHEME, "");
  const clean = bare.startsWith("www.") ? bare.slice(4) : bare;
  if (clean.length <= room) return clean;

  const split = clean.indexOf("/");
  const host = split < 0 ? clean : clean.slice(0, split);
  const segments =
    split < 0
      ? []
      : clean
          .slice(split)
          .split("/")
          .filter((part) => part !== "");

  const label = (parts: readonly string[]): string =>
    `${host}/…${parts
      .map((part) => (QUERY_OR_FRAGMENT.test(part) ? part : `/${part}`))
      .join("")}`;

  const kept: string[] = [];
  for (let i = segments.length - 1; i >= 0; i -= 1) {
    if (label([...kept, segments[i]!]).length > room) break;
    kept.unshift(segments[i]!);
  }

  const cut = kept.length === 0 ? `${host}/…` : label(kept);
  if (cut.length <= room) return cut;

  return `${clean.slice(0, Math.max(0, room - 1))}…`;
}
