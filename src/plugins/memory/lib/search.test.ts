import { describe, expect, test } from "bun:test";

import { SEARCH_TERM_LIMIT } from "../constants";
import {
  filterConcepts,
  filterTokensOf,
  queryTokensOf,
  scoreConcept,
  searchExpressionOf,
  sortConcepts,
} from "./search";
import type { Concept, MemoryKind } from "../types";

const concept = (name: string, over: Partial<Concept> = {}): Concept => ({
  name,
  kind: "fact" as MemoryKind,
  scope: "project",
  projectId: null,
  summary: "",
  details: "",
  tags: [],
  attributes: [],
  links: [],
  importance: 50,
  version: 1,
  createdAt: 0,
  updatedAt: 0,
  accessedAt: 0,
  accessCount: 0,
  sessionId: "",
  writeReason: "",
  ...over,
});

const tagged = concept("deploy", {
  kind: "procedure",
  tags: ["stripe"],
  summary: "how a deploy is cut",
  details: "the runbook mentions the billing webhook only in passing",
});

const prose = concept("billing", {
  summary: "a long paragraph about invoicing",
  details: "stripe appears here once, in a sentence about retries",
});

describe("a query's words, and where they land", () => {
  test("the query is lowercased into words, and one word typed twice is searched once", () => {
    expect(queryTokensOf("  Stripe   WebHook ")).toEqual(["stripe", "webhook"]);
    expect(queryTokensOf("stripe Stripe stripe")).toEqual(["stripe"]);
    expect(queryTokensOf("key-rotation")).toEqual(["key-rotation"]);
    expect(queryTokensOf("")).toEqual([]);
  });

  test("the pane's filter drops the one-letter words a table of slugs cannot answer with", () => {
    expect(filterTokensOf("s t stripe")).toEqual(["stripe"]);
  });

  test("the FTS expression quotes every term, so a word cannot become query syntax", () => {
    expect(searchExpressionOf("Stripe OR billing")).toBe(
      '"stripe" OR "or" OR "billing"',
    );

    expect(searchExpressionOf('billing" "refund')).toBe(
      '"billing" OR "refund"',
    );
    expect(searchExpressionOf("!!!")).toBe("");
  });

  test("a query of paragraphs is cut to the terms it is worth", () => {
    const long = Array.from(
      { length: 40 },
      (_, at) => `term${String(at)}`,
    ).join(" ");
    const terms = searchExpressionOf(long).split(" OR ");
    expect(terms.length).toBe(SEARCH_TERM_LIMIT);
    expect(terms[0]).toBe('"term0"');
  });

  test("a tag outranks the same word buried in the details", () => {
    const hits = filterConcepts([prose, tagged], "stripe");
    expect(hits.hits.map((hit) => hit.concept.name)).toEqual([
      "deploy",
      "billing",
    ]);
    expect(hits.total).toBe(2);

    expect(hits.hits[0].matched.length).toBeGreaterThan(0);
  });

  test("a word no record uses answers nothing, rather than the nearest thing", () => {
    const hits = filterConcepts([tagged, prose], "kubernetes");
    expect(hits.hits).toEqual([]);
    expect(hits.total).toBe(0);
  });

  test("every word has to land somewhere for a record to be a hit", () => {
    const hits = filterConcepts([tagged], "stripe kubernetes");
    expect(hits.hits).toEqual([]);
  });

  test("the slug is worth the most: naming a concept is the surest match there is", () => {
    const named = concept("stripe-refund", { summary: "how refunds work" });
    const scored = scoreConcept(named, ["stripe"]);
    const buried = scoreConcept(prose, ["stripe"]);
    expect(scored.score).toBeGreaterThan(buried.score);
  });
});

describe("the store's own order, when no query is ranking", () => {
  test("importance leads, then what was reached for", () => {
    const ranked = sortConcepts([
      concept("loud", { importance: 90 }),
      concept("quiet", { importance: 10 }),
      concept("recent", { importance: 90, accessedAt: 500 }),
    ]);
    expect(ranked.map((entry) => entry.name)).toEqual([
      "recent",
      "loud",
      "quiet",
    ]);
  });
});
