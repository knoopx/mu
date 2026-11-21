import { describe, expect, test } from "bun:test";

import { MENTION_NAME_MIN_LENGTH } from "../constants";
import type { SkillRow } from "../types";
import {
  danglingOf,
  linkCountsOf,
  linksOf,
  neighbourhoodOf,
  statedLinksOf,
} from "./links";

const page = (name: string, over: Partial<SkillRow> = {}): SkillRow => ({
  name,
  description: `what ${name} is for`,
  body: `the steps of ${name}`,
  origin: "written",
  plugin: "",
  reason: "worked it out once",
  sessionId: "",
  related: [],
  version: 1,
  createdAt: 0,
  updatedAt: 0,
  accessedAt: 0,
  accessCount: 0,
  ...over,
});

describe("the relations a shelf states", () => {
  test("a declared name resolves to the page, and the same pair is stated once", () => {
    const shelf = [
      page("release-day", {
        related: ["deploy-freeze"],

        body: "the freeze procedure is in deploy-freeze; read it first",
      }),
      page("deploy-freeze"),
    ];

    const links = linksOf(shelf);
    expect(links.filter((link) => link.from === "release-day")).toHaveLength(1);
    expect(links[0]).toEqual({
      from: "release-day",
      to: "deploy-freeze",
      kind: "declared",
      dangling: false,
    });
  });

  test("a name with no page behind it is kept, marked, and not counted as a connection", () => {
    const shelf = [page("release-day", { related: ["deploy-freeze"] })];

    const links = linksOf(shelf);
    expect(links).toHaveLength(1);
    expect(links[0]).toMatchObject({ to: "deploy-freeze", dangling: true });
    expect(danglingOf(links)).toEqual(["deploy-freeze"]);

    expect(linkCountsOf(shelf, links).get("release-day")).toBe(0);
  });

  test("a page whose text holds another page's name is tied to it, and the tie is labelled", () => {
    const shelf = [
      page("run-book", { body: "before anything, read the jujutsu page" }),
      page("jujutsu"),
    ];

    const links = linksOf(shelf);
    expect(links).toHaveLength(1);
    expect(links[0]).toMatchObject({
      from: "run-book",
      to: "jujutsu",
      kind: "mention",
      dangling: false,
    });
    expect(linkCountsOf(shelf).get("jujutsu")).toBe(1);
  });

  test("a page naming itself is not a relation, and a one-letter name never mentions one", () => {
    const shelf = [
      page("run-book", {
        related: ["run-book"],
        body: "run-book, run-book again",
      }),
      page("q", {
        description: "a single letter, and the word run-book in it",
      }),
    ];

    const links = linksOf(shelf);
    expect(links.filter((link) => link.from === "run-book")).toEqual([]);

    expect(
      links.filter((link) => link.to.length < MENTION_NAME_MIN_LENGTH),
    ).toEqual([]);
  });

  test("the counts run in both directions, and an orphan is stated as one", () => {
    const shelf = [
      page("release-day", { related: ["deploy-freeze"] }),
      page("deploy-freeze", { related: ["run-book"] }),
      page("run-book"),
      page("stray-page"),
    ];

    const counts = linkCountsOf(shelf);
    expect(counts.get("release-day")).toBe(1);

    expect(counts.get("deploy-freeze")).toBe(2);
    expect(counts.get("run-book")).toBe(1);
    expect(counts.get("stray-page")).toBe(0);
  });
});

describe("one page's corner of the graph", () => {
  const shelf = [
    page("release-day", { related: ["deploy-freeze", "gone-page"] }),
    page("deploy-freeze", { body: "the release-day page tells you when" }),
  ];

  test("what this page points at comes before what points at it", () => {
    const neighbours = neighbourhoodOf(shelf[0], shelf);
    expect(
      neighbours.map((entry) => `${entry.direction}:${entry.page.name}`),
    ).toEqual(["out:deploy-freeze", "in:deploy-freeze"]);
  });

  test("a declared relation is read before a mention of the same kind of step", () => {
    const withMentions = [
      page("release-day", { related: ["deploy-freeze"] }),
      page("deploy-freeze"),
      page("run-book", { body: "release-day matters here" }),
    ];

    expect(
      neighbourhoodOf(withMentions[0], withMentions).map(
        (entry) => `${entry.direction}/${entry.kind}:${entry.page.name}`,
      ),
    ).toEqual(["out/declared:deploy-freeze", "in/mention:run-book"]);
  });

  test("a page's own statements are separable from the shelf's, for the dangling line", () => {
    const stated = statedLinksOf(shelf[0], shelf);
    expect(danglingOf(stated)).toEqual(["gone-page"]);

    expect(danglingOf(linksOf(shelf))).toEqual(["gone-page"]);
  });
});
