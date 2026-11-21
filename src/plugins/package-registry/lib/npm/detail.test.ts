import { describe, expect, test } from "bun:test";

import { detailOf } from "./detail";
import { MAX_DEPENDENCY_ROWS, MAX_README_CHARS } from "../../constants";

const many = (count: number): Record<string, string> =>
  Object.fromEntries(
    Array.from({ length: count }, (_, at) => [`dep-${String(at)}`, "^1.0.0"]),
  );

const document = {
  name: "tiny-ipc",
  description: "A tiny IPC layer",
  "dist-tags": { latest: "3.1.0", next: "4.0.0-beta.1" },
  maintainers: [{ name: "someone", email: "someone@example.com" }],
  time: {
    created: "2024-01-02T00:00:00.000Z",
    modified: "2026-09-30T00:00:00.000Z",
    "3.0.0": "2025-05-01T00:00:00.000Z",
    "3.1.0": "2026-09-30T00:00:00.000Z",
  },
  keywords: ["ipc", "rpc"],
  versions: {
    "3.0.0": {
      description: "older",
      license: "MIT",
      engines: { node: ">=18" },
      dependencies: { ms: "^2.1.3" },
      dist: { fileCount: 6, unpackedSize: 40_000 },
    },
    "3.1.0": {
      description: "A tiny IPC layer",
      license: "MIT",
      engines: { node: ">=18" },
      homepage: "https://example.com/tiny-ipc",
      repository: { url: "git+https://github.com/example/tiny-ipc.git" },
      dependencies: many(MAX_DEPENDENCY_ROWS + 7),
      readme: `# tiny-ipc\n\n${"body ".repeat(MAX_README_CHARS)}`,
      dist: { fileCount: 9, unpackedSize: 52_000 },
    },
  },
};

describe("detailOf", () => {
  test("no version named answers the latest, with the record that comes with it", () => {
    const { detail, error } = detailOf(document, "");

    expect(error).toBe("");
    expect(detail?.version).toBe("3.1.0");
    expect(detail?.latest).toBe("3.1.0");
    expect(detail?.license).toBe("MIT");
    expect(detail?.requires).toBe("node >=18");
    expect(detail?.repository).toBe(
      "git+https://github.com/example/tiny-ipc.git",
    );
    expect(detail?.publishedAt).toBe("2026-09-30");
    expect(detail?.updatedAt).toBe("2026-09-30");
    expect(detail?.releaseCount).toBe(2);
    expect(detail?.sizeBytes).toBe(52_000);
    expect(detail?.downloads).toBe(-1);
  });

  test("a version that is not published says so and names the latest", () => {
    const { detail, error } = detailOf(document, "9.9.9");

    expect(detail).toBeNull();
    expect(error).toContain("npm has no version 9.9.9");
    expect(error).toContain("the latest is 3.1.0");
  });

  test("an old version named is answered for that version", () => {
    const { detail } = detailOf(document, "3.0.0");

    expect(detail?.version).toBe("3.0.0");
    expect(detail?.latest).toBe("3.1.0");
    expect(detail?.dependencies).toHaveLength(1);
    expect(detail?.publishedAt).toBe("2025-05-01");
  });

  test("a dependency list past the budget is cut, and the answer says how many were", () => {
    const { detail } = detailOf(document, "");

    expect(detail?.dependencies).toHaveLength(MAX_DEPENDENCY_ROWS);
    expect(detail?.dependenciesOmitted).toBe(7);
  });

  test("a README past the budget is kept as an opening and marked as cut", () => {
    const { detail } = detailOf(document, "");

    expect(detail?.readme.startsWith("# tiny-ipc")).toBe(true);
    expect(detail?.readme.length ?? 0).toBeLessThan(MAX_README_CHARS + 40);
    expect(detail?.readmeTruncated).toBe(true);
  });

  test("the releases listed are the recent ones, newest first", () => {
    const { detail } = detailOf(document, "");

    expect(detail?.releases.map((release) => release.version)).toEqual([
      "3.1.0",
      "3.0.0",
    ]);
    expect(detail?.releases[0]?.files).toBe("9 files");
  });
});
