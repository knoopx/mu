// The registry's four tools are thin: a name or a query goes in, a record or a
// ranked list comes back out. The lib that does the reading and ranking is tested
// beside itself; this file stands at the command — the shape a model sees, the
// name check that refuses before any request leaves, and the wiring that turns a
// registry answer into the figure the model is handed. Every subject is its own,
// because a record is kept for a day and a kept record would answer the next test.
import { beforeEach, describe, expect, test } from "vitest";
import {
  DEFAULT_SEARCH_LIMIT,
  MAX_NAME_CHARS,
  NPM_FETCH_TOOL,
  NPM_SEARCH_TOOL,
  PYPI_FETCH_TOOL,
  PYPI_SEARCH_TOOL,
  REGISTRY_TOOLS,
} from "../constants";
import {
  npmDownloadsUrl,
  npmPackageUrl,
  npmSearchUrl,
  packagePageUrl,
  packageRefOf,
  pypiPackageUrl,
  pypiSearchUrl,
} from "../lib/registry/urls";
import { npmFetchCommand } from "./npmFetch";
import { npmSearchPackagesCommand as npmSearch } from "./npmSearchPackages";
import { pypiFetchCommand } from "./pypiFetch";
import { pypiSearchPackagesCommand } from "./pypiSearchPackages";

async function call(
  command: unknown,
  params: Record<string, unknown>,
): Promise<{ text: string; details: Record<string, unknown> }> {
  const result = (await (
    command as { execute: (...args: unknown[]) => Promise<unknown> }
  ).execute("call", params, undefined)) as {
    content: { type: string; text?: string }[];
    details: unknown;
  };
  return {
    text: result.content
      .map((part) => (part.type === "text" ? (part.text ?? "") : ""))
      .join("\n"),
    details: result.details as Record<string, unknown>,
  };
}

// The registries' answers, swapped per test and matched by url, because one fetch
// tool asks the registry for the record and then for the download count.
const fetched: string[] = [];
let hub: { match: string; body: string; code?: number }[] = [];
beforeEach(() => {
  fetched.length = 0;
  hub = [];
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = String(input);
    fetched.push(url);
    const hit = hub.find((entry) => url.includes(entry.match));
    return new Response(hit?.body ?? "", { status: hit?.code ?? 200 });
  }) as typeof fetch;
});

const npmPayload = {
  name: "zod",
  description: "TypeScript-first schema validation",
  license: "MIT",
  homepage: "https://zod.dev",
  repository: { url: "git+https://github.com/colinhacks/zod.git" },
  keywords: ["typescript", "validation"],
  maintainers: [{ name: "colinhacks" }],
  "dist-tags": { latest: "3.23.8" },
  versions: {
    "3.23.8": {
      description: "TypeScript-first schema validation",
      license: "MIT",
      engines: { node: ">=18" },
      dependencies: { "dep-b": "^2.0.0", "dep-a": "^1.0.0" },
      dist: { fileCount: 5, unpackedSize: 1234567 },
      readme: "# zod\nTypeScript-first schema validation.",
    },
  },
  time: {
    "3.23.8": "2024-06-01T00:00:00.000Z",
    modified: "2024-06-02T00:00:00.000Z",
  },
};

const pypiPayload = {
  info: {
    name: "httpx",
    summary: "A next generation HTTP client",
    version: "0.27.0",
    license_expression: "BSD-3-Clause",
    requires_python: ">=3.8",
    author: "Tom Christie",
    keywords: "http, client",
    classifiers: ["Programming Language :: Python :: 3"],
    requires_dist: ["certifi", "rfc3986[idna2008] <2"],
    project_urls: {
      Homepage: "https://www.httpx.org",
      Repository: "https://github.com/encode/httpx",
    },
    description: "# httpx\nA next generation HTTP client.",
  },
  urls: [
    {
      filename: "httpx-0.27.0-py3-none-any.whl",
      packagetype: "bdist_wheel",
      size: 65000,
      upload_time: "2024-05-01T00:00:00.000Z",
    },
    {
      filename: "httpx-0.27.0.tar.gz",
      packagetype: "sdist",
      size: 122000,
      upload_time: "2024-05-01T00:00:00.000Z",
    },
  ],
  releases: {
    "0.27.0": [
      {
        filename: "httpx-0.27.0.tar.gz",
        packagetype: "sdist",
        size: 122000,
        upload_time: "2024-05-01T00:00:00.000Z",
      },
    ],
  },
};

const pypiSearchHtml =
  '<a class="package-snippet" href="/project/httpx/">' +
  '<h3 class="package-snippet__title">httpx ' +
  '<span class="package-snippet__version">0.27.0</span></h3>' +
  '<p class="package-snippet__description">A next generation HTTP client.</p>' +
  "</a>";

describe("the registry tools' shape", () => {
  test("each names itself the way the registry and the constants know it", () => {
    expect(REGISTRY_TOOLS).toEqual([
      NPM_SEARCH_TOOL,
      NPM_FETCH_TOOL,
      PYPI_SEARCH_TOOL,
      PYPI_FETCH_TOOL,
    ]);
    expect(npmSearch.name).toBe(NPM_SEARCH_TOOL);
    expect(npmFetchCommand.name).toBe(NPM_FETCH_TOOL);
    expect(pypiSearchPackagesCommand.name).toBe(PYPI_SEARCH_TOOL);
    expect(pypiFetchCommand.name).toBe(PYPI_FETCH_TOOL);
  });

  test("each carries an icon, a label and words that are not empty", () => {
    expect(npmSearch.icon).toBe("search");
    expect(npmSearch.label).toBe("npm Search");
    expect(npmFetchCommand.icon).toBe("download");
    expect(npmFetchCommand.label).toBe("npm Package");
    expect(pypiSearchPackagesCommand.icon).toBe("search");
    expect(pypiSearchPackagesCommand.label).toBe("PyPI Search");
    expect(pypiFetchCommand.icon).toBe("download");
    expect(pypiFetchCommand.label).toBe("PyPI Package");
    for (const command of [
      npmSearch,
      npmFetchCommand,
      pypiSearchPackagesCommand,
      pypiFetchCommand,
    ]) {
      expect(command.description.length).toBeGreaterThan(0);
      expect(command.promptSnippet?.length ?? 0).toBeGreaterThan(0);
      expect(command.executionMode).toBe("parallel");
      expect(Array.isArray(command.promptGuidelines)).toBe(true);
      expect(command.promptGuidelines?.length ?? 0).toBeGreaterThan(0);
    }
  });

  test("a search wants a query and allows a limit", () => {
    for (const command of [npmSearch, pypiSearchPackagesCommand]) {
      const schema = command.parameters as unknown as {
        properties: Record<string, Record<string, unknown>>;
        required: string[];
      };
      expect(schema.required).toContain("query");
      expect(schema.properties.query?.minLength).toBe(1);
      expect(schema.properties.limit).toBeDefined();
    }
  });

  test("a fetch wants a package and allows a version", () => {
    for (const command of [npmFetchCommand, pypiFetchCommand]) {
      const schema = command.parameters as unknown as {
        properties: Record<string, Record<string, unknown>>;
        required: string[];
      };
      expect(schema.required).toEqual(["package"]);
      expect(schema.properties.package?.maxLength).toBe(MAX_NAME_CHARS);
      expect(schema.properties.version).toBeDefined();
    }
  });
});

describe("packageRefOf", () => {
  test("it takes a bare npm name apart cleanly", () => {
    expect(packageRefOf("npm", "zod")).toEqual({ name: "zod", error: "" });
  });

  test("it takes a scoped npm name apart cleanly", () => {
    expect(packageRefOf("npm", "@scope/name")).toEqual({
      name: "@scope/name",
      error: "",
    });
  });

  test("it refuses a name with nothing in it", () => {
    expect(packageRefOf("npm", "   ")).toEqual({
      name: "",
      error: "missing required parameter: package",
    });
  });

  test("it refuses a name with a space in it", () => {
    expect(packageRefOf("npm", "has space").error).toContain("has a space in it");
  });

  test("it refuses a name that walks a path", () => {
    expect(packageRefOf("npm", "a/../b").error).toContain("walks a path");
    expect(packageRefOf("npm", "a//b").error).toContain("walks a path");
  });

  test("it refuses a name past the length one may be", () => {
    const ref = packageRefOf("npm", "x".repeat(MAX_NAME_CHARS + 1));
    expect(ref.error).toContain(`past the ${String(MAX_NAME_CHARS)}`);
  });

  test("it refuses an npm name whose slash is not one scope", () => {
    expect(packageRefOf("npm", "scope/name").error).toContain(
      "is not a single @scope/name",
    );
    expect(packageRefOf("npm", "@scope/name/extra").error).toContain(
      "is not a single @scope/name",
    );
  });

  test("it folds a PyPI name's case and separators", () => {
    expect(packageRefOf("pypi", "Django")).toEqual({
      name: "django",
      error: "",
    });
    expect(packageRefOf("pypi", "Zope.Page")).toEqual({
      name: "zope-page",
      error: "",
    });
    expect(packageRefOf("pypi", "pydantic_settings")).toEqual({
      name: "pydantic-settings",
      error: "",
    });
  });

  test("it refuses a slash on PyPI, which only an npm scope uses", () => {
    expect(packageRefOf("pypi", "a/b").error).toContain("only an npm scope uses");
  });
});

describe("the registry urls", () => {
  test("it builds the npm search url from the query and the limit", () => {
    expect(npmSearchUrl("zod", 10)).toBe(
      "https://registry.npmjs.org/-/v1/search?text=zod&size=10",
    );
  });

  test("it builds the npm package url, with a version when one is named", () => {
    expect(npmPackageUrl("zod")).toBe("https://registry.npmjs.org/zod");
    expect(npmPackageUrl("zod", "3.23.8")).toBe(
      "https://registry.npmjs.org/zod/3.23.8",
    );
  });

  test("it builds the npm download url and escapes a scoped name", () => {
    expect(npmDownloadsUrl("@scope/name")).toContain("%40scope%2Fname");
  });

  test("it builds the PyPI package url, with a release when one is named", () => {
    expect(pypiPackageUrl("httpx")).toBe("https://pypi.org/pypi/httpx/json");
    expect(pypiPackageUrl("httpx", "0.27.0")).toBe(
      "https://pypi.org/pypi/httpx/0.27.0/json",
    );
  });

  test("it builds the PyPI search url from the query", () => {
    expect(pypiSearchUrl("httpx")).toBe("https://pypi.org/search/?q=httpx");
  });

  test("it builds the package page url for each registry", () => {
    expect(packagePageUrl("npm", "zod")).toBe("https://www.npmjs.com/package/zod");
    expect(packagePageUrl("pypi", "httpx")).toBe(
      "https://pypi.org/project/httpx/",
    );
  });
});

describe("the commands refuse before they ask", () => {
  test("npm-search refuses a query with nothing in it", async () => {
    const answer = await call(npmSearch, { query: "   " });
    expect(answer.details.status).toBe("failed");
    expect(fetched).toHaveLength(0);
  });

  test("pypi-search refuses a query with nothing in it", async () => {
    const answer = await call(pypiSearchPackagesCommand, { query: "" });
    expect(answer.details.status).toBe("failed");
    expect(fetched).toHaveLength(0);
  });

  test("npm-fetch refuses a name that is not one", async () => {
    const answer = await call(npmFetchCommand, { package: "has space" });
    expect(answer.details.status).toBe("failed");
    expect(fetched).toHaveLength(0);
  });

  test("pypi-fetch refuses a slash PyPI does not use", async () => {
    const answer = await call(pypiFetchCommand, { package: "a/b" });
    expect(answer.details.status).toBe("failed");
    expect(fetched).toHaveLength(0);
  });
});

describe("the commands end to end", () => {
  test("npm-search ranks what the registry found", async () => {
    hub = [
      {
        match: "registry.npmjs.org/-/v1/search",
        body: JSON.stringify({
          objects: [
            {
              package: {
                name: "zod",
                version: "3.23.8",
                description: "TypeScript-first schema validation",
                date: "2024-06-01",
                publisher: { username: "colinhacks" },
              },
            },
          ],
          total: 1,
        }),
      },
    ];
    const answer = await call(npmSearch, { query: "zod" });
    expect(answer.details.status).toBe("ok");
    const hits = answer.details.hits as { name: string; version: string }[];
    expect(hits[0].name).toBe("zod");
    expect(hits[0].version).toBe("3.23.8");
    expect(answer.details.total).toBe(1);
  });

  test("npm-fetch reads the record and the download count", async () => {
    hub = [
      { match: "registry.npmjs.org/zod", body: JSON.stringify(npmPayload) },
      {
        match: "api.npmjs.org/downloads",
        body: JSON.stringify({ downloads: 100 }),
      },
    ];
    const answer = await call(npmFetchCommand, { package: "zod" });
    expect(answer.details.status).toBe("ok");
    const detail = answer.details.detail as {
      name: string;
      version: string;
      license: string;
      requires: string;
      downloads: number;
      dependencies: { name: string }[];
    };
    expect(detail.name).toBe("zod");
    expect(detail.version).toBe("3.23.8");
    expect(detail.license).toBe("MIT");
    expect(detail.requires).toBe("node >=18");
    expect(detail.downloads).toBe(100);
    expect(detail.dependencies.map((dep) => dep.name)).toEqual([
      "dep-a",
      "dep-b",
    ]);
  });

  test("pypi-search ranks what the page found", async () => {
    hub = [{ match: "pypi.org/search", body: pypiSearchHtml }];
    const answer = await call(pypiSearchPackagesCommand, { query: "httpx" });
    expect(answer.details.status).toBe("ok");
    const hits = answer.details.hits as { name: string; version: string }[];
    expect(hits[0].name).toBe("httpx");
    expect(hits[0].version).toBe("0.27.0");
  });

  test("pypi-fetch reads the project's record", async () => {
    hub = [
      { match: "pypi.org/pypi/httpx/json", body: JSON.stringify(pypiPayload) },
    ];
    const answer = await call(pypiFetchCommand, { package: "httpx" });
    expect(answer.details.status).toBe("ok");
    const detail = answer.details.detail as {
      name: string;
      version: string;
      license: string;
      requires: string;
    };
    expect(detail.name).toBe("httpx");
    expect(detail.version).toBe("0.27.0");
    expect(detail.license).toBe("BSD-3-Clause");
    expect(detail.requires).toBe(">=3.8");
  });

  test("the default search limit is what a query without one asks for", () => {
    expect(DEFAULT_SEARCH_LIMIT).toBe(10);
  });
});