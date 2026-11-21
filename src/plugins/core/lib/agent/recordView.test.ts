import { describe, expect, test } from "bun:test";

import {
  hitColumnsOf,
  hitRowsByIdOf,
  nothingAnswerOf,
  searchNothingOf,
} from "./recordView";

const product = {
  id: "8410",
  name: "Pa de motlle integral",
  brand: "Ardiest",
  pack: "460 g",
  price: 2.15,
  unitPrice: "4,67 €/kg",
};

const euro = (price: number): string => `${price.toFixed(2)} €`;

describe("the rows a store draws for its hits", () => {
  test("the store's own id keys the row, and the limit cuts the list", () => {
    const rows = hitRowsByIdOf(
      [product, { ...product, id: "9122" }],
      1,
      (hit) => ({
        primary: hit.name,
        secondary: hit.brand,
        badge: euro(hit.price),
      }),
    );

    expect(rows).toHaveLength(1);
    expect(rows[0]).toEqual({
      key: "hit-8410",
      primary: "Pa de motlle integral",
      secondary: "Ardiest",
      badge: "2.15 €",
    });
  });

  test("a store's own cells ride along with the key", () => {
    const [row] = hitRowsByIdOf([product], 5, (hit) => ({
      primary: hit.name,
      secondary: "",
      badge: "",
      cover: { src: "https://shelf.example/pa.jpg", glyph: "local-dining" },
      ...(hit.price > 1 ? { tone: "neutral", primaryMuted: true } : {}),
    }));

    expect(row?.cover).toEqual({
      src: "https://shelf.example/pa.jpg",
      glyph: "local-dining",
    });
    expect(row?.primaryMuted).toBe(true);
  });
});

describe("the columns every store states for a priced product", () => {
  test("the id, the product's words, the brand, the price and the price per unit", () => {
    expect(hitColumnsOf(product, 46, euro)).toEqual({
      id: "8410",
      product: "Pa de motlle integral",
      brand: "Ardiest",
      price: "2.15 €",
      per_unit: "4,67 €/kg",
    });
  });

  test("a column the store does not have is not sent, and a long name is cut", () => {
    expect(
      hitColumnsOf(
        { ...product, brand: "", unitPrice: "", name: "Un pa llarg de motlle" },
        10,
        euro,
      ),
    ).toEqual({
      id: "8410",
      product: "Un pa llar…",
      price: "2.15 €",
    });
  });
});

describe("a store search that answered with nothing", () => {
  test("the store's own error stands when the store failed", () => {
    expect(
      searchNothingOf(
        { status: "failed", error: "the shelf did not answer" },
        [],
        "try one plainer word",
      ),
    ).toBe("the shelf did not answer");
  });

  test("no rows leaves the store's own suggestion for plainer words", () => {
    expect(
      searchNothingOf(
        { status: "no-results", error: "" },
        [],
        "try one plainer word",
      ),
    ).toBe("try one plainer word");
  });

  test("a store answering not-found means it, where a plain search does not", () => {
    const figure = { status: "not-found", error: "" };

    expect(nothingAnswerOf(figure, [], "try one plainer word")).toBe("");
    expect(searchNothingOf(figure, [], "try one plainer word")).toBe(
      "try one plainer word",
    );
  });

  test("rows, and the answer is not nothing", () => {
    expect(
      searchNothingOf(
        { status: "ok", error: "" },
        [product],
        "try one plainer word",
      ),
    ).toBe("");
  });
});
