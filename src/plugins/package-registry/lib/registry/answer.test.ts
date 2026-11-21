import { describe, expect, test } from "bun:test";

import { detailAnswerOf, searchAnswerOf } from "./answer";
import type { DetailFigure, PackageDetail, SearchFigure } from "../../types";

const search = (over: Partial<SearchFigure> = {}): SearchFigure => ({
  status: "ok",
  source: "npm",
  query: "tiny ipc",
  hits: [
    {
      name: "tiny-ipc",
      version: "3.1.0",
      description: "A tiny IPC layer for node",
      publishedAt: "2026-09-30",
      publisher: "someone",
      score: 42.1,
      url: "https://www.npmjs.com/package/tiny-ipc",
    },
  ],
  shown: 1,
  notShown: 0,
  total: 9,
  error: "",
  elapsedMs: 20,
  cached: false,
  ...over,
});

const detail = (over: Partial<PackageDetail> = {}): PackageDetail => ({
  source: "npm",
  name: "tiny-ipc",
  version: "3.1.0",
  latest: "3.1.0",
  summary: "A tiny IPC layer",
  license: "MIT",
  requires: "node >=18",
  homepage: "https://example.com/tiny-ipc",
  repository: "git+https://github.com/example/tiny-ipc.git",
  documentation: "",
  keywords: ["ipc"],
  classifiers: [],
  classifiersOmitted: 0,
  dependencies: [{ name: "ms", range: "^2.1.3" }],
  dependenciesOmitted: 7,
  releases: [
    {
      version: "3.1.0",
      publishedAt: "2026-09-30",
      files: "9 files",
      size: 52_000,
    },
  ],
  releaseCount: 22,
  sizeBytes: 52_000,
  maintainers: ["someone"],
  publishedAt: "2026-09-30",
  updatedAt: "2026-09-30",
  readme: "# tiny-ipc\n\nSay it in one line.",
  readmeTruncated: false,
  downloads: 18_400,
  ...over,
});

const detailFigure = (over: Partial<DetailFigure> = {}): DetailFigure => ({
  status: "ok",
  source: "npm",
  name: "tiny-ipc",
  version: "3.1.0",
  detail: detail(),
  error: "",
  elapsedMs: 30,
  cached: false,
  ...over,
});

describe("searchAnswerOf", () => {
  test("the hits are the answer, and no figure of the search is restated", () => {
    const answer = searchAnswerOf(search({ total: 9 }));

    expect(answer).toContain("tiny-ipc");
    expect(answer).toContain("3.1.0");

    expect(answer).not.toContain("tiny ipc");
    expect(answer).not.toContain("registry total");
    expect(answer).not.toContain(" 9 ");
  });

  test("a cut list states no tally of what it left out", () => {
    const answer = searchAnswerOf(search({ hits: [], notShown: 3 }));
    const withHits = searchAnswerOf(search({ notShown: 4 }));

    expect(withHits).not.toContain("more results");
    expect(answer).toContain("no package matched");
  });

  test("the ranking is attributed, so a rank is not read as a review", () => {
    expect(searchAnswerOf(search())).toContain("the registry's own ranking");
    expect(
      searchAnswerOf(search({ source: "pypi", query: "http client" })),
    ).toContain("PyPI's search page");
  });

  test("a registry that would not answer is the error, not an empty list", () => {
    const answer = searchAnswerOf(
      search({
        status: "failed",
        hits: [],
        error: "the registry answered HTTP 500",
      }),
    );

    expect(answer).toContain("HTTP 500");
    expect(answer).not.toContain("no packages");
  });
});

describe("detailAnswerOf", () => {
  test("the record's payload is answered; its figures are not", () => {
    const answer = detailAnswerOf(detailFigure());

    expect(answer).toContain("A tiny IPC layer");
    expect(answer).toContain("ms");

    expect(answer).not.toContain("MIT");
    expect(answer).not.toContain("22 releases");
    expect(answer).not.toContain("18k/wk");
  });

  test("a cut dependency list says neither the whole count nor what was left out", () => {
    const answer = detailAnswerOf(detailFigure());

    expect(answer).toContain("runtime dependencies");
    expect(answer).not.toContain("8 runtime dependencies");
    expect(answer).not.toContain("7 not listed");
  });

  test("a README is an opening, and says so when it was cut", () => {
    const whole = detailAnswerOf(detailFigure());
    const cut = detailAnswerOf(
      detailFigure({ detail: detail({ readmeTruncated: true }) }),
    );

    expect(whole).toContain("Say it in one line.");
    expect(whole).not.toContain("characters");
    expect(cut).toContain("README cut");
  });

  test("a package that is not there is refused in the registry's words", () => {
    const answer = detailAnswerOf(
      detailFigure({
        status: "not-found",
        detail: null,
        error:
          "npm has no package named tiny-ipc — search for the name with npm-search-packages",
      }),
    );

    expect(answer).toContain("no package named tiny-ipc");
    expect(answer).toContain("npm-search-packages");
  });
});
