import {
  forgetGhCredential,
  ghCredentialOf,
  signedInToGithub,
} from "../ghCredential";
import { readCache, writeCache } from "../../../core/lib/utils/datedCache";
import {
  API_ROOT,
  API_VERSION,
  CACHE_TTL_MS,
  CLIENT_NAME,
  RAW_ROOT,
  REQUEST_TIMEOUT_MS,
} from "../../constants";
import type { GithubRate } from "../../types";

type ReplyStatus = "ok" | "failed" | "unsupported";

export interface GithubReply {
  status: ReplyStatus;

  code: number;

  json: unknown;

  text: string;

  error: string;
  rate: GithubRate;

  cached: boolean;
  ms: number;
}

export interface RequestOptions {
  signal?: AbortSignal;

  refresh?: boolean;
}

const NO_RATE: GithubRate = { limit: 0, remaining: 0 };

export const TOKEN_HINT =
  "this read needs a signed-in account, and mu signs in as the `gh` CLI does — run `gh auth login` (mu never reads a token from the environment)";

export const encodePath = (path: string): string =>
  path
    .split("/")
    .filter((part) => part !== "")
    .map((part) => encodeURIComponent(part))
    .join("/");

export const queryOf = (params: Record<string, string | number>): string =>
  new URLSearchParams(
    Object.entries(params).map(([key, value]) => [key, String(value)]),
  ).toString();

function rateOf(headers: Headers): GithubRate {
  const number = (name: string): number => {
    const value = headers.get(name);
    const parsed = Number.parseInt(value ?? "", 10);
    return Number.isFinite(parsed) ? parsed : 0;
  };
  return {
    limit: number("x-ratelimit-limit"),
    remaining: number("x-ratelimit-remaining"),
  };
}

const scopeOf = (url: string): string =>
  url.startsWith(API_ROOT)
    ? url.slice(API_ROOT.length + 1)
    : url.startsWith(RAW_ROOT)
      ? url.slice(RAW_ROOT.length + 1)
      : url;

const messageOf = (json: unknown): string => {
  if (typeof json !== "object" || json === null) return "";
  const message = (json as Record<string, unknown>)["message"];
  return typeof message === "string" ? message : "";
};

function rateNote(rate: GithubRate, authenticated: boolean): string {
  return authenticated
    ? `GitHub's rate limit for the gh account is spent (0 of ${String(rate.limit)} reads left, mu's cache is the only fast read for a day)`
    : `GitHub's rate limit for unauthenticated reads is spent — ${TOKEN_HINT}`;
}

function failureNote(
  code: number,
  json: unknown,
  rate: GithubRate,
  url: string,
  authenticated: boolean,
): string {
  const message = messageOf(json);
  const scope = scopeOf(url);

  if (code === 404)
    return `not found: ${scope} — no such repository, ref, path, number or tag`;
  if (code === 401)
    return `GitHub refused the credential the gh CLI gave: ${message === "" ? "it is not accepted" : message} — check \`gh auth status\``;

  if (code === 403)
    return rate.remaining <= 0
      ? rateNote(rate, authenticated)
      : `GitHub refused the call: ${message}`;
  if (code === 422) return `GitHub could not use the request: ${message}`;
  if (code === 451)
    return `the repository is unavailable for legal reasons where this request was made: ${scope}`;
  if (code >= 500)
    return `GitHub answered ${String(code)} for ${scope} — try again shortly`;
  return message === ""
    ? `GitHub answered ${String(code)} for ${scope}`
    : `GitHub answered ${String(code)} for ${scope}: ${message}`;
}

interface CachedRead {
  code: number;
  text: string;
  rate: GithubRate;
}

const CACHED_NAMESPACE = "github";

async function cachedEntry(url: string): Promise<CachedRead | null> {
  const hit = await readCache<CachedRead>(CACHED_NAMESPACE, url, CACHE_TTL_MS);
  if (hit === null || typeof hit.value?.text !== "string") return null;
  return hit.value;
}

function requestSignal(signal?: AbortSignal): {
  signal: AbortSignal;
  done: () => void;
} {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  const aborted = (): void => controller.abort();
  signal?.addEventListener("abort", aborted, { once: true });
  return {
    signal: controller.signal,
    done: () => {
      clearTimeout(timer);
      signal?.removeEventListener("abort", aborted);
    },
  };
}

const ok = (
  code: number,
  body: unknown,
  text: string,
  reply: Partial<GithubReply>,
): GithubReply => ({
  status: "ok",
  code,
  json: body,
  text,
  error: "",
  rate: NO_RATE,
  cached: false,
  ms: 0,
  ...reply,
});

const refused = (
  code: number,
  error: string,
  rate: GithubRate,
  ms: number,
): GithubReply => ({
  status: "failed",
  code,
  json: null,
  text: "",
  error,
  rate,
  cached: false,
  ms,
});

function unreachable(error: string, ms: number): GithubReply {
  return { ...ok(0, null, "", { ms }), status: "unsupported", error };
}

function headersOf(raw: boolean, token: string): Record<string, string> {
  const headers: Record<string, string> = {
    Accept: raw ? "application/vnd.github.raw" : "application/vnd.github+json",
    "User-Agent": CLIENT_NAME,
    "X-GitHub-Api-Version": API_VERSION,
  };
  if (token !== "") headers["Authorization"] = `Bearer ${token}`;
  return headers;
}

async function hitOf(url: string, raw: boolean): Promise<GithubReply | null> {
  const hit = await cachedEntry(url);
  if (hit === null) return null;
  return ok(hit.code, raw ? null : parseJson(hit.text), raw ? hit.text : "", {
    rate: hit.rate,
    cached: true,
  });
}

async function settledOf(
  response: Response,
  raw: boolean,
  url: string,
  ms: number,
  authenticated: boolean,
): Promise<GithubReply> {
  const rate = rateOf(response.headers);
  const text = await response.text();

  if (!response.ok) {
    if (response.status === 401) forgetGhCredential();
    return refused(
      response.status,
      failureNote(response.status, parseJson(text), rate, url, authenticated),
      rate,
      ms,
    );
  }

  const json = raw ? null : parseJson(text);
  if (!raw && json === null)
    return refused(
      response.status,
      `GitHub answered something that is not JSON for ${scopeOf(url)}`,
      rate,
      ms,
    );

  void writeCache(CACHED_NAMESPACE, url, {
    code: response.status,
    text,
    rate,
  } satisfies CachedRead);
  return ok(response.status, json, raw ? text : "", { rate, ms });
}

async function get(
  url: string,
  raw: boolean,
  options: RequestOptions,
): Promise<GithubReply> {
  const cancelled = (): boolean => options.signal?.aborted === true;

  if (cancelled()) return unreachable("the call was cancelled", 0);

  if (options.refresh !== true) {
    const hit = await hitOf(url, raw);
    if (hit !== null) return hit;
  }

  const token = await ghCredentialOf();
  const { signal, done } = requestSignal(options.signal);
  const started = Date.now();

  try {
    const response = await fetch(url, {
      headers: headersOf(raw, token),
      signal,
      redirect: "follow",
    });
    return await settledOf(
      response,
      raw,
      url,
      Date.now() - started,
      token !== "",
    );
  } catch (error: unknown) {
    if (cancelled())
      return unreachable("the call was cancelled", Date.now() - started);
    const reason = error instanceof Error ? error.message : String(error);
    return unreachable(
      `GitHub is unreachable: ${reason}`,
      Date.now() - started,
    );
  } finally {
    done();
  }
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

export const apiGet = (
  path: string,
  options: RequestOptions = {},
): Promise<GithubReply> =>
  get(`${API_ROOT}/${path.replace(/^\//, "")}`, false, options);

export const rawGet = (
  path: string,
  options: RequestOptions = {},
): Promise<GithubReply> =>
  get(`${RAW_ROOT}/${path.replace(/^\//, "")}`, true, options);
