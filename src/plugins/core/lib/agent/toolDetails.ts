export const detailRecord = (
  details: unknown,
): Record<string, unknown> | null =>
  typeof details === "object" && details !== null && !Array.isArray(details)
    ? (details as Record<string, unknown>)
    : null;

export const detailsAs = <D>(details: unknown): D | null => {
  const record = detailRecord(details);
  return record === null ? null : (record as unknown as D);
};

export const detailText = (value: unknown, fallback = ""): string =>
  typeof value === "string" ? value : fallback;

export const detailNumber = (value: unknown): number =>
  typeof value === "number" && Number.isFinite(value) ? value : 0;

export const detailOptionalNumber = (value: unknown): number | null =>
  typeof value === "number" && Number.isFinite(value) ? value : null;

export const detailFlag = (value: unknown, fallback: boolean): boolean =>
  typeof value === "boolean" ? value : fallback;

export const detailWord = <W extends string>(
  value: unknown,
  words: readonly W[],
  fallback: W | null = null,
): W | null =>
  typeof value === "string" && (words as readonly string[]).includes(value)
    ? (value as W)
    : fallback;

export const detailList = <T>(value: unknown): T[] =>
  Array.isArray(value) ? (value as T[]) : [];

export const detailRows = <R>(
  value: unknown,
  read: (entry: unknown) => R | null,
): R[] =>
  detailList<unknown>(value)
    .map(read)
    .filter((row): row is R => row !== null);

export const figureHeadOf = <F extends { status: unknown }, S extends string>(
  details: unknown,
  words: readonly S[],
  rows: readonly (keyof F)[] = [],
): { figure: F; status: S } | null => {
  const figure = detailsAs<F>(details);
  if (figure === null) return null;
  const status = detailWord(figure.status, words);
  if (status === null) return null;
  for (const field of rows) {
    if (!Array.isArray(figure[field])) return null;
  }
  return { figure, status };
};

export const figureOf = <
  F extends { status: unknown },
  S extends string,
  B extends object,
>(
  details: unknown,
  words: readonly S[],
  body: (figure: F) => B,
  rows: readonly (keyof F)[] = [],
): (B & { status: S }) | null => {
  const head = figureHeadOf<F, S>(details, words, rows);
  if (head === null) return null;
  return Object.assign({}, body(head.figure), { status: head.status });
};

export interface FigureTail {
  error: string;
  elapsedMs: number;
  cached: boolean;
}

export const figureTailOf = (figure: {
  error?: unknown;
  elapsedMs?: unknown;
  cached?: unknown;
}): FigureTail => ({
  error: detailText(figure.error),
  elapsedMs: detailNumber(figure.elapsedMs),
  cached: detailFlag(figure.cached, false),
});

export const drawnStatusOf = <S extends string>(
  itemStatus: string,
  figure: { status: S } | null,
  failed: S,
  absent: S,
): S => (itemStatus === "error" ? failed : (figure?.status ?? absent));

// The status words every tool answer carries in its figure.
export const ANSWER_STATUSES = [
  "ok",
  "no-results",
  "not-found",
  "failed",
] as const;

export type AnswerStatus = (typeof ANSWER_STATUSES)[number];

export interface PricedProduct {
  id: string;
  name: string;
  brand: string;
  pack: string;
  price: number;
  unitPrice: string;
}

export const detailRowsWithId = <R extends { id: string }>(
  value: unknown,
  read: (entry: unknown) => R | null,
): R[] => detailRows(value, read).filter((row) => row.id !== "");

export const detailStrings = (value: unknown): string[] =>
  detailList<unknown>(value).filter(
    (entry): entry is string => typeof entry === "string",
  );
