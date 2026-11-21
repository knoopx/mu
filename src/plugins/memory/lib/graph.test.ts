import { describe, expect, test } from "bun:test";

import { linkCountsOf, linksOfConcept, resolvedLinksOf } from "./graph";
import type { Concept, MemoryKind } from "../types";

const concept = (name: string, over: Partial<Concept> = {}): Concept => ({
  name,
  kind: "person" as MemoryKind,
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

const ada = concept("ada", {
  kind: "person",
  links: [{ to: "stripe", rel: "works at" }],
});
const stripe = concept("stripe", { kind: "company" });
const ghost = concept("payments", {
  kind: "system",
  links: [{ to: "deleted-vendor", rel: "calls" }],
});

const all = [ada, stripe, ghost];

describe("resolving a link", () => {
  test("a link by name lands on the record of that name", () => {
    const links = resolvedLinksOf(all);
    const owns = links.find((link) => link.rel === "works at");
    expect(owns?.dangling).toBe(false);
    expect(owns?.to).toBe(stripe.name);
  });

  test("a link to a name the store no longer holds is marked, not dropped", () => {
    const links = resolvedLinksOf(all);
    const missing = links.find((link) => link.rel === "calls");
    expect(missing?.dangling).toBe(true);
    expect(missing?.to).toBe("deleted-vendor");
  });

  test("a record that links to itself is marked, because that link leads nowhere", () => {
    const self = concept("oncall", {
      links: [{ to: "oncall", rel: "mirrors" }],
    });
    const [link] = linksOfConcept(self, [...all, self]);
    expect(link.dangling).toBe(true);
    expect(link.from).toBe("oncall");
    expect(link.to).toBe("oncall");
  });

  test("the Links column counts both ends of a real link, and nothing for a dangling one", () => {
    const counts = linkCountsOf(all);
    expect(counts.get(ada.name)).toBe(1);
    expect(counts.get(stripe.name)).toBe(1);

    expect(counts.get(ghost.name) ?? 0).toBe(0);
  });
});
