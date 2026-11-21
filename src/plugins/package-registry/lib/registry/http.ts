import {
  fetchText,
  type BytesLoader,
  type BytesReply,
} from "../../../core/lib/net/bytes";
import {
  asJson,
  asText,
  readSource,
  type SourceRead,
} from "../../../core/lib/net/sourceRead";
import {
  CACHE_NAMESPACE,
  CACHE_TTL_MS,
  REQUEST_TIMEOUT_MS,
} from "../../constants";

export interface ReadInput {
  url: string;
  signal?: AbortSignal;

  load?: BytesLoader;
}

export const fetchReply: BytesLoader = (url, signal) =>
  fetchText({
    url,
    headers: { accept: "application/json, text/html;q=0.9" },
    timeoutMs: REQUEST_TIMEOUT_MS,
    signal,
  });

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
    source: "the registry",
    decode: asJson<T>,
  });
}

export async function readHtml({
  url,
  signal,
  load = fetchReply,
}: ReadInput): Promise<SourceRead<string>> {
  return readSource<string>({
    url,
    signal,
    load,
    namespace: CACHE_NAMESPACE,
    ttlMs: CACHE_TTL_MS,
    source: "the registry",
    decode: asText,
    keep: (body) => body.trim() !== "",
  });
}
