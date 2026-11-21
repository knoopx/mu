import { describe, expect, test } from "bun:test";

import {
  amountOf,
  cheapestOf,
  medianPrice,
  medianPriceOf,
  pricesOf,
  priceSpread,
  sortedPrices,
} from "./money";

const cents = (price: number): string =>
  price <= 0 ? "" : `${price.toFixed(2)} €`;

describe("amountOf", () => {
  test("a service may answer a price as a string", () => {
    expect(amountOf("2.10")).toBe(2.1);
    expect(amountOf("0.500")).toBe(0.5);
  });

  test("a localized spelling of a decimal is still one figure", () => {
    expect(amountOf("2,99")).toBe(2.99);
    expect(amountOf("1.234,50")).toBe(1234.5);
    expect(amountOf("1,234.50")).toBe(1234.5);
    expect(amountOf("4.50 €")).toBe(4.5);
  });

  test("a figure that does not parse is no figure, never a price said as zero", () => {
    expect(amountOf("kg")).toBe(0);
    expect(amountOf("")).toBe(0);
    expect(amountOf(undefined)).toBe(0);
    expect(amountOf(Number.NaN)).toBe(0);
    expect(amountOf(Number.NaN, -1)).toBe(-1);
  });

  test("a number is already a figure and keeps its precision", () => {
    expect(amountOf(356.27000427246094)).toBe(356.27000427246094);
  });
});

describe("the figures over a list", () => {
  test("the middle is the middle of the prices stated", () => {
    expect(medianPrice([4.5, 1.2, 9])).toBe(4.5);
    expect(medianPrice([4.5, 1.2])).toBe(2.85);
    expect(medianPrice([])).toBe(0);
  });

  test("a price a service left unpriced is left out of the arithmetic", () => {
    expect(sortedPrices([4.5, 0, Number.NaN, 1.2])).toEqual([1.2, 4.5]);
    expect(medianPrice([0, 0])).toBe(0);
  });

  test("the span says one price when every price is the same, and nothing when there are none", () => {
    expect(priceSpread([2, 2], cents)).toBe("2.00 €");
    expect(priceSpread([1, 3.5], cents)).toBe("1.00 € – 3.50 €");
    expect(priceSpread([0, 0], cents)).toBe("");
  });

  test("the span is written in the caller's spelling of a price", () => {
    const grouped = (price: number): string => `${Math.round(price)} GBP`;
    expect(priceSpread([1.4, 3.6], grouped)).toBe("1 GBP – 4 GBP");
  });
});

describe("the figures over a list of rows", () => {
  const row = (id: string, price: number): { id: string; price: number } => ({
    id,
    price,
  });
  const rows = [row("1", 4.5), row("2", 0), row("3", 1.2)];

  test("the prices are the rows that stated one, in the order they were listed", () => {
    expect(pricesOf(rows)).toEqual([4.5, 1.2]);
    expect(pricesOf([])).toEqual([]);
    expect(pricesOf([row("x", Number.NaN)])).toEqual([]);
  });

  test("the cheapest is a row, not a figure, and a blank price never wins", () => {
    expect(cheapestOf(rows)?.id).toBe("3");
    expect(cheapestOf([row("1", 0)])).toBeNull();
    expect(cheapestOf([])).toBeNull();
  });

  test("the middle of rows is the middle of the prices they state", () => {
    expect(medianPriceOf(rows)).toBe(2.85);
    expect(medianPriceOf([])).toBe(0);
  });
});
