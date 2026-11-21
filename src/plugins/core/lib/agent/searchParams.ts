import { Type } from "typebox";
import { bounded } from "../utils/limits";

export const limitParam = (
  unit: string,
  fallback: number,
  max: number,
  note = "",
) =>
  Type.Optional(
    Type.Number({
      minimum: 1,
      maximum: max,
      description: `How many ${unit} to return (default ${String(
        fallback,
      )}, maximum ${String(max)})${note}`,
    }),
  );

export const limitOf = (
  limit: number | undefined,
  fallback: number,
  max: number,
): number => bounded(limit, fallback, max);

export const pageOf = (page: number | undefined, max: number): number =>
  bounded(page, 1, max);

export const queryWordsOf = (
  raw: string | undefined,
  maxChars: number,
): string => (raw ?? "").trim().slice(0, maxChars);

const PAGED_NOTE = "The answer names the next page worth asking for.";

export const pageParam = (max: number, note: string = PAGED_NOTE) =>
  Type.Optional(
    Type.Number({
      minimum: 1,
      maximum: max,
      description: `Which page of the match to take, counting from 1 (default 1). ${note}`,
    }),
  );
