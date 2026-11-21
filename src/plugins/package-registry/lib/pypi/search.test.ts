import { describe, expect, test } from "bun:test";

import { hitsOf } from "./search";

const snippet = (
  name: string,
  version: string,
  description: string,
): string => `
  <a class="package-snippet" href="/project/${name}/">
    <h3 class="package-snippet__title">
      ${name}
      <span class="package-snippet__version">${version}</span>
    </h3>
    <p class="package-snippet__description">${description}</p>
  </a>`;

const page = (...snippets: string[]): string =>
  `<html><body><form>search</form>${snippets.join("")}<nav>pager</nav></body></html>`;

describe("hitsOf", () => {
  test("a snippet becomes a row named by its project", () => {
    const hits = hitsOf(
      page(
        snippet("ziggy", "2.0.7", "A python library for zigging"),
        snippet("zignifier", "1.1.0", "Zignify things"),
      ),
    );

    expect(hits.map((hit) => hit.name)).toEqual(["ziggy", "zignifier"]);
    expect(hits[0]?.version).toBe("2.0.7");
    expect(hits[0]?.description).toBe("A python library for zigging");
    expect(hits[0]?.url).toBe("https://pypi.org/project/ziggy/");
  });

  test("a name is not printed twice, with and without its version", () => {
    const [hit] = hitsOf(
      page(snippet("httpx", "0.27.0", "next-gen HTTP client")),
    );

    expect(hit?.name).toBe("httpx");
    expect(hit?.name.includes("0.27.0")).toBe(false);
  });

  test("a page that is a search form and a pager has no rows", () => {
    expect(hitsOf(page())).toHaveLength(0);
    expect(hitsOf("<html><body>no results</body></html>")).toHaveLength(0);
  });

  test("whitespace inside the markup does not become whitespace in the row", () => {
    const [hit] = hitsOf(
      page(
        snippet("narrow", "1.0.0", "a line\n      broken   across the markup"),
      ),
    );

    expect(hit?.description).toBe("a line broken across the markup");
  });
});
