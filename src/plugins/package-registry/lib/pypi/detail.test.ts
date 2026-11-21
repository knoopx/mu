import { describe, expect, test } from "bun:test";

import { dependencyOf, detailOf } from "./detail";

const payload = {
  info: {
    name: "httpx",
    summary: "next-gen HTTP client",
    version: "0.27.0",
    license: "",
    license_expression: "BSD-3-Clause",
    requires_python: ">=3.8",
    author: "Encode",
    keywords: "http, client ,web",
    classifiers: [
      "License :: OSI Approved :: BSD License",
      "Programming Language :: Python :: 3.12",
    ],
    requires_dist: [
      "certifi",
      "httpcore>=1.0.0,<2.0",
      "h2>=3,<5; python_version < '3.9'",
      "brotli; platform_python_implementation == 'CPython'",
    ],
    project_urls: {
      Documentation: "https://www.python-httpx.org",
      Homepage: "https://github.com/encode/httpx",
      Source: "https://github.com/encode/httpx",
    },
    description: "# httpx\n\nA client for humans.",
  },
  urls: [
    {
      filename: "httpx-0.27.0-py3-none-any.whl",
      packagetype: "bdist_wheel",
      size: 71_000,
      upload_time: "2024-08-01T00:00:00Z",
    },
    {
      filename: "httpx-0.27.0.tar.gz",
      packagetype: "sdist",
      size: 120_000,
      upload_time: "2024-08-01T00:00:00Z",
    },
  ],
  releases: {
    "0.26.0": [
      {
        packagetype: "bdist_wheel",
        size: 60_000,
        upload_time: "2023-10-01T00:00:00Z",
      },
    ],
    "0.27.0": [
      {
        packagetype: "bdist_wheel",
        size: 71_000,
        upload_time: "2024-08-01T00:00:00Z",
      },
      {
        packagetype: "sdist",
        size: 120_000,
        upload_time: "2024-08-01T00:00:00Z",
      },
    ],
  },
};

describe("dependencyOf", () => {
  test("a bare requirement is a name and nothing else", () => {
    expect(dependencyOf("certifi")).toEqual({ name: "certifi", range: "" });
  });

  test("extras do not become part of the name", () => {
    expect(dependencyOf("watchfiles[reload]>=0.20")).toEqual({
      name: "watchfiles",
      range: ">=0.20",
    });
  });

  test("a marker stays with the requirement it applies to", () => {
    expect(dependencyOf("h2>=3,<5; python_version < '3.9'")).toEqual({
      name: "h2",
      range: ">=3,<5 (python_version < '3.9')",
    });
  });
});

describe("detailOf", () => {
  test("the record is read for the questions a caller asks it", () => {
    const detail = detailOf(payload, "");

    expect(detail?.version).toBe("0.27.0");
    expect(detail?.license).toBe("BSD-3-Clause");
    expect(detail?.requires).toBe(">=3.8");
    expect(detail?.homepage).toBe("https://github.com/encode/httpx");
    expect(detail?.documentation).toBe("https://www.python-httpx.org");
    expect(detail?.keywords).toEqual(["http", "client", "web"]);
    expect(detail?.sizeBytes).toBe(120_000);
    expect(detail?.publishedAt).toBe("2024-08-01");
    expect(detail?.updatedAt).toBe("2024-08-01");
    expect(detail?.releaseCount).toBe(2);
  });

  test("the requirements keep their markers", () => {
    const detail = detailOf(payload, "");
    const h2 = detail?.dependencies.find((dep) => dep.name === "h2");

    expect(h2?.range).toBe(">=3,<5 (python_version < '3.9')");
  });

  test("a release says what it ships as", () => {
    const detail = detailOf(payload, "");
    const newest = detail?.releases[0];

    expect(newest?.version).toBe("0.27.0");
    expect(newest?.files).toBe("1 wheel, 1 sdist");
    expect(detail?.releases.map((release) => release.version)).toEqual([
      "0.27.0",
      "0.26.0",
    ]);
  });

  test("a release named that the record does not answer for is refused, not relabelled", () => {
    expect(detailOf(payload, "0.26.0")).toBeNull();
  });

  test("a record with no version in it is no record at all", () => {
    expect(detailOf({ info: { name: "ghost" } }, "")).toBeNull();
  });
});
