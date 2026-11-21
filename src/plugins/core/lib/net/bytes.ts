export interface BytesReply {
  code: number;

  body: string;

  error: string;
}

export type BytesLoader = (
  url: string,
  signal?: AbortSignal,
) => Promise<BytesReply>;

export interface RequestInput {
  url: string;
  headers?: Readonly<Record<string, string>>;

  timeoutMs: number;

  signal?: AbortSignal;

  body?: string;
}

type Outcome = { response: Response } | { failure: string };

async function request({
  url,
  headers,
  timeoutMs,
  signal,
  body,
}: RequestInput): Promise<Outcome> {
  const controller = new AbortController();
  let expired = false;
  const timer = setTimeout(() => {
    expired = true;
    controller.abort();
  }, timeoutMs);
  const stop = (): void => controller.abort();
  signal?.addEventListener("abort", stop, { once: true });

  try {
    const response = await fetch(url, {
      signal: controller.signal,
      ...(headers === undefined ? {} : { headers }),
      ...(body === undefined || body === "" ? {} : { method: "POST", body }),
    });
    return { response };
  } catch (error: unknown) {
    if (expired) return { failure: `no answer in ${String(timeoutMs)}ms` };
    const why = error instanceof Error ? error.message : String(error);
    return { failure: why };
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", stop);
  }
}

export async function fetchText(input: RequestInput): Promise<BytesReply> {
  const outcome = await request(input);
  if ("failure" in outcome)
    return { code: 0, body: "", error: outcome.failure };

  const { response } = outcome;
  const body = await response.text();
  return {
    code: response.status,
    body,
    error: response.ok ? "" : `HTTP ${String(response.status)}`,
  };
}

export const detailOf = (body: string): string => {
  try {
    const parsed = JSON.parse(body) as { error?: string; message?: string };
    const line = parsed?.error ?? parsed?.message;
    if (typeof line === "string" && line.trim() !== "") return line.trim();
  } catch {}
  return (
    body
      .replace(/<[^>]*>/g, " ")
      .split(/\r?\n/)
      .map((line) => line.trim())
      .find((line) => line !== "") ?? ""
  );
};

export function failureOf(source: string, reply: BytesReply): string {
  if (reply.code === 0) return `${source} did not answer: ${reply.error}`;
  const line = detailOf(reply.body);
  return line === ""
    ? `${source} answered HTTP ${String(reply.code)}`
    : `${source} answered HTTP ${String(reply.code)}: ${line.slice(0, 160)}`;
}
