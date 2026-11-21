export const CHARS_PER_TOKEN = 4;

export const tokensOf = (chars: number): number =>
  Math.max(0, Math.round(chars / CHARS_PER_TOKEN));

export const sizeFigureOf = (chars: number): string => {
  const tokens = tokensOf(chars);
  if (tokens < 1000) return `${String(tokens)} tok`;
  const thousands = Math.round(tokensOf(chars) / 100) / 10;
  return Number.isInteger(thousands)
    ? `${String(thousands)}k tok`
    : `${thousands.toFixed(1)}k tok`;
};
