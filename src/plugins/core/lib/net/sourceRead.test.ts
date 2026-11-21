import { fakeDisk } from "../../../../../test/disk";
import { afterEach, beforeEach, expect, test } from "vitest";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { detailOf, failureOf, type BytesReply } from "./bytes";
import { readSource, asJson, asText } from "./sourceRead";

const previousCache = process.env["XDG_CACHE_HOME"];

beforeEach(() => {
  process.env["XDG_CACHE_HOME"] = fakeDisk.folder("mu-net-test");
});

afterEach(() => {
  process.env["XDG_CACHE_HOME"] = previousCache;
});

const reply = (code: number, body: string, error = ""): BytesReply => ({
  code,
  body,
  error,
});

const loaderOf =
  (answers: BytesReply[], seen: number[]) =>
  async (url: string): Promise<BytesReply> => {
    seen.push(1);
    const answer = answers[Math.min(seen.length - 1, answers.length - 1)];
    return reply(answer.code, answer.body, answer.error);
  };

const read = (
  url: string,
  answers: BytesReply[],
  seen: number[],
  extra: Record<string, unknown> = {},
) =>
  readSource<unknown>({
    url,
    namespace: "mu-net-test",
    ttlMs: 60_000,
    source: "the hub",
    decode: asJson,
    load: loaderOf(answers, seen),
    ...extra,
  });

test("a body that parses is the value, and says it came off the network", async () => {
  const seen: number[] = [];
  const result = await read(
    "https://example.test/a",
    [reply(200, `{"n":1}`)],
    seen,
  );

  expect(result.status).toBe("ok");
  expect(result.value).toEqual({ n: 1 });
  expect(result.cached).toBe(false);
  expect(result.elapsedMs).toBeGreaterThanOrEqual(0);
});

test("the second read of one URL is answered from the cache, not the source", async () => {
  const seen: number[] = [];
  const first = await read(
    "https://example.test/same",
    [reply(200, `{"n":1}`)],
    seen,
  );
  const second = await read(
    "https://example.test/same",
    [reply(200, `{"n":2}`)],
    seen,
  );

  expect(first.cached).toBe(false);
  expect(second.cached).toBe(true);
  expect(second.value).toEqual({ n: 1 });
  expect(seen).toHaveLength(1);
});

test("two keys over one URL are two reads", async () => {
  const seen: number[] = [];
  const xml = await read(
    "https://example.test/one",
    [reply(200, `"x"`)],
    seen,
    {
      key: "xml:https://example.test/one",
    },
  );
  const json = await read(
    "https://example.test/one",
    [reply(200, `"j"`)],
    seen,
    {
      key: "json:https://example.test/one",
    },
  );

  expect(xml.value).toBe("x");
  expect(json.value).toBe("j");
  expect(seen).toHaveLength(2);
});

test("a thing that is not there is a not-found, and is not kept", async () => {
  const seen: number[] = [];
  const first = await read("https://example.test/gone", [reply(404, "")], seen);
  const second = await read(
    "https://example.test/gone",
    [reply(200, `{"n":9}`)],
    seen,
  );

  expect(first.status).toBe("not-found");
  expect(first.value).toBeNull();
  expect(first.error).toBe("");

  expect(second.status).toBe("ok");
  expect(second.value).toEqual({ n: 9 });
  expect(seen).toHaveLength(2);
});

test("a service that answers badly is a failure in its own words, never an empty answer", async () => {
  const seen: number[] = [];
  const result = await read(
    "https://example.test/boom",
    [reply(500, `<html><body>Upstream is down</body></html>`)],
    seen,
  );

  expect(result.status).toBe("failed");
  expect(result.error).toContain("the hub answered HTTP 500");
  expect(result.error).toContain("Upstream is down");
});

test("a body that will not decode is a failure that says what could not be read", async () => {
  const seen: number[] = [];
  const result = await read(
    "https://example.test/junk",
    [reply(200, `not json`)],
    seen,
  );

  expect(result.status).toBe("failed");
  expect(result.error).toContain("the hub answered something that is not JSON");
});

test("a read's own reading of a code outranks the code", async () => {
  const seen: number[] = [];
  const result = await read(
    "https://example.test/private",
    [reply(401, `{"error":"Invalid username or password."}`)],
    seen,
    {
      refuse: (asked: BytesReply) =>
        asked.code === 401
          ? {
              status: "not-found" as const,
              error: "the hub would not show this to an anonymous read",
            }
          : null,
    },
  );

  expect(result.status).toBe("not-found");
  expect(result.error).toContain("anonymous read");
});

test("a body that is a bad moment is not kept, so the next read asks again", async () => {
  const seen: number[] = [];
  const answers = [reply(200, `   `), reply(200, `{"n":3}`)];

  const blank = await read("https://example.test/page", answers, seen, {
    decode: asText,
    keep: (body: string) => body.trim() !== "",
  });
  const filled = await read("https://example.test/page", answers, seen, {
    decode: asText,
    keep: (body: string) => body.trim() !== "",
  });

  expect(blank.value).toBe("   ");
  expect(filled.cached).toBe(false);
  expect(filled.value).toBe(`{"n":3}`);
  expect(seen).toHaveLength(2);
});

test("kept bytes a reader can no longer use are a miss, not a failure", async () => {
  const seen: number[] = [];

  await read(
    "https://example.test/shape",
    [reply(200, `<html>hi</html>`)],
    seen,
    {
      decode: asText,
    },
  );
  const json = await read(
    "https://example.test/shape",
    [reply(200, `{"n":4}`)],
    seen,
    {
      decode: asJson,
    },
  );

  expect(json.status).toBe("ok");
  expect(json.value).toEqual({ n: 4 });
  expect(seen).toHaveLength(2);
});

test("the service's own line is what a refusal says, JSON or HTML", () => {
  expect(detailOf(`{"error":"no such repo"}`)).toBe("no such repo");
  expect(detailOf(`{"message":"rate limited","documentation":"x"}`)).toBe(
    "rate limited",
  );
  expect(detailOf(`<html>\n<body>  Bad Gateway  </body>\n</html>`)).toBe(
    "Bad Gateway",
  );
  expect(detailOf("")).toBe("");
});

test("the words a failure wears name which service failed", () => {
  expect(failureOf("the marketplace", reply(0, "", "socket hang up"))).toBe(
    "the marketplace did not answer: socket hang up",
  );
  expect(failureOf("the registry", reply(503, ""))).toBe(
    "the registry answered HTTP 503",
  );
  expect(failureOf("the registry", reply(404, `{"error":"not found"}`))).toBe(
    "the registry answered HTTP 404: not found",
  );
});
