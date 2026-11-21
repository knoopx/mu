export function ftsTokensOf(query: string, minLength = 1): string[] {
  const found = query.toLowerCase().match(/[\p{L}\p{N}_-]+/gu) ?? [];
  return [...new Set(found)].filter((token) => token.length >= minLength);
}

export function ftsExpressionOf(query: string, maxTerms: number): string {
  const tokens = ftsTokensOf(query);
  if (tokens.length === 0) return "";
  return tokens
    .slice(0, maxTerms)
    .map((token) => `"${token.replaceAll('"', '""')}"`)
    .join(" OR ");
}

export const ftsWeights = (weights: readonly number[]): string =>
  weights.join(", ");
