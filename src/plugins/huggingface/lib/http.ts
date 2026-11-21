import {
  fetchText,
  type BytesLoader,
  type BytesReply,
} from "../../core/lib/net/bytes";
import {
  asJson,
  readSource,
  type SourceRead,
  type SourceRefusal,
} from "../../core/lib/net/sourceRead";
import {
  CACHE_NAMESPACE,
  CACHE_TTL_MS,
  REQUEST_TIMEOUT_MS,
} from "../constants";

export interface ReadInput {
  url: string;
  signal?: AbortSignal;

  load?: BytesLoader;
}

export const fetchReply: BytesLoader = (url, signal) =>
  fetchText({
    url,
    headers: { accept: "application/json" },
    timeoutMs: REQUEST_TIMEOUT_MS,
    signal,
  });

function privateRepo(reply: BytesReply): SourceRefusal | null {
  if (reply.code !== 401 || !/invalid username or password/i.test(reply.body)) {
    return null;
  }
  return {
    status: "not-found",
    error:
      "the hub would not show this repo to an anonymous read: it is private, or it is not there",
  };
}

export async function readJson<T>({
  url,
  signal,
  load = fetchReply,
}: ReadInput): Promise<SourceRead<T>> {
  return readSource<T>({
    url,
    signal,
    load,
    namespace: CACHE_NAMESPACE,
    ttlMs: CACHE_TTL_MS,
    source: "the hub",
    decode: asJson<T>,
    refuse: privateRepo,
  });
}
