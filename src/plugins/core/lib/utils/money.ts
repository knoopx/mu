export function amountOf(value: unknown, fallback = 0): number {
  if (typeof value === "number")
    return Number.isFinite(value) ? value : fallback;
  if (typeof value !== "string") return fallback;

  const cleaned = value.replace(/[^\d.,-]/g, "").trim();
  if (cleaned === "") return fallback;

  const comma = cleaned.lastIndexOf(",");
  const dot = cleaned.lastIndexOf(".");
  const spelled =
    comma > dot
      ? cleaned.replace(/\./g, "").replace(",", ".")
      : cleaned.replace(/,/g, "");

  const parsed = Number.parseFloat(spelled);
  return Number.isFinite(parsed) ? parsed : fallback;
}

export const sortedPrices = (prices: readonly number[]): number[] =>
  prices
    .filter((price) => Number.isFinite(price) && price > 0)
    .sort((a, b) => a - b);

export function medianPrice(prices: readonly number[]): number {
  const sorted = sortedPrices(prices);
  if (sorted.length === 0) return 0;
  const at = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1
    ? (sorted[at] ?? 0)
    : ((sorted[at - 1] ?? 0) + (sorted[at] ?? 0)) / 2;
}

export function priceSpread(
  prices: readonly number[],
  label: (price: number) => string,
): string {
  const sorted = sortedPrices(prices);
  if (sorted.length === 0) return "";
  const low = sorted[0] ?? 0;
  const high = sorted[sorted.length - 1] ?? 0;
  if (low === high) return label(low);
  return `${label(low)} – ${label(high)}`;
}

export interface Priced {
  readonly price: number;
}

export const pricedRowsOf = <R extends Priced>(rows: readonly R[]): R[] =>
  rows.filter((row) => Number.isFinite(row.price) && row.price > 0);

export const pricesOf = <R extends Priced>(rows: readonly R[]): number[] =>
  pricedRowsOf(rows).map((row) => row.price);

export const medianPriceOf = <R extends Priced>(rows: readonly R[]): number =>
  medianPrice(pricesOf(rows));

export function cheapestOf<R extends Priced>(rows: readonly R[]): R | null {
  const priced = pricedRowsOf(rows);
  if (priced.length === 0) return null;
  return priced.reduce((best, row) => (row.price < best.price ? row : best));
}
