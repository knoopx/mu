import { readCache, writeCache } from "../utils/datedCache";
import { failureOf, type BytesLoader, type BytesReply } from "./bytes";

export type SourceStatus = "ok" | "not-found" | "failed";

export interface SourceRead<T> {
  status: SourceStatus;

  code: number;

  value: T | null;

  error: string;

  cached: boolean;

  elapsedMs: number;
}

export interface SourceRefusal {
  status: Exclude<SourceStatus, "ok">;
  error: string;
}

export interface SourceReadInput<T> {
  url: string;

  namespace: string;
  ttlMs: number;

  source: string;

  decode: (body: string) => T;

  signal?: AbortSignal;

  load: BytesLoader;

  key?: string;

  refuse?: (reply: BytesReply) => SourceRefusal | null;

  keep?: (body: string) => boolean;
}

interface Kept {
  text: string;
}

export async function readSource<T>({
  url,
  namespace,
  ttlMs,
  source,
  decode,
  signal,
  load,
  key,
  refuse,
  keep = () => true,
}: SourceReadInput<T>): Promise<SourceRead<T>> {
  const started = Date.now();
  const scope = key ?? url;

  const hit = await readCache<Kept>(namespace, scope, ttlMs);
  const kept =
    hit === null || typeof hit.value?.text !== "string" ? null : hit.value.text;
  if (kept !== null) {
    try {
      return {
        status: "ok",
        code: 200,
        value: decode(kept),
        error: "",
        cached: true,
        elapsedMs: Date.now() - started,
      };
    } catch {}
  }

  const reply = await load(url, signal);

  const refusal = refuse?.(reply) ?? null;
  if (refusal !== null)
    return {
      status: refusal.status,
      code: reply.code,
      value: null,
      error: refusal.error,
      cached: false,
      elapsedMs: Date.now() - started,
    };

  if (reply.code === 404)
    return {
      status: "not-found",
      code: 404,
      value: null,
      error: "",
      cached: false,
      elapsedMs: Date.now() - started,
    };

  if (reply.code < 200 || reply.code >= 300)
    return {
      status: "failed",
      code: reply.code,
      value: null,
      error: failureOf(source, reply),
      cached: false,
      elapsedMs: Date.now() - started,
    };

  if (keep(reply.body))
    await writeCache(namespace, scope, { text: reply.body });

  try {
    return {
      status: "ok",
      code: reply.code,
      value: decode(reply.body),
      error: "",
      cached: false,
      elapsedMs: Date.now() - started,
    };
  } catch (error: unknown) {
    const why = error instanceof Error ? error.message : String(error);
    return {
      status: "failed",
      code: reply.code,
      value: null,
      error: `${source} answered something that is not JSON: ${why}`,
      cached: false,
      elapsedMs: Date.now() - started,
    };
  }
}

export interface Refusal {
  status: Exclude<SourceStatus, "ok">;
  error: string;
  elapsedMs: number;
  cached: boolean;
}

export function refusalOf(
  read: SourceRead<unknown>,
  notFound: string,
): Refusal {
  if (read.status === "not-found")
    return {
      status: "not-found",
      error: read.error === "" ? notFound : read.error,
      elapsedMs: read.elapsedMs,
      cached: false,
    };
  return {
    status: "failed",
    error: read.error,
    elapsedMs: read.elapsedMs,
    cached: false,
  };
}

export const asText = (body: string): string => body;

export const asJson = <T>(body: string): T => JSON.parse(body) as T;
