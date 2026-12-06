// web-fetch reads one page through a headless browser. The browser is what leaves the
// process, so `fetchPageText` in `lib/browser` is where these tests stand: the URL
// reading, the cleaning, the capping and the day's cache above it all run for real.
import { beforeEach, describe, expect, test, vi } from "vitest";
import { fetchPageText } from "../lib/browser";
import { webFetchCommand } from "./webFetch";

vi.mock("../lib/browser", () => ({ fetchPageText: vi.fn() }));

const load = vi.mocked(fetchPageText);

async function call(
  params: { url: string },
): Promise<{ text: string; details: Record<string, unknown> }> {
  const result = (await webFetchCommand.execute(
    "call",
    params,
    undefined,
    undefined,
    {} as never,
  )) as {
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

beforeEach(() => {
  load.mockReset();
});

describe("web-fetch", () => {
  test("it answers with the page as clean text, images left as their words", async () => {
    load.mockResolvedValue(
      "# Title\n\n![The logo](https://example.com/logo.png)\n\nBody text\n",
    );
    const answer = await call({ url: "https://one.example.com/page" });
    expect(answer.details.status).toBe("ok");
    expect(answer.details.host).toBe("one.example.com");
    expect(answer.text).toContain("Body text");
    expect(answer.text).toContain("The logo");
    expect(answer.text).not.toContain("![The logo]");
  });

  test("it says so when the page came back with no text at all", async () => {
    load.mockResolvedValue("");
    const answer = await call({ url: "https://two.example.com/blank" });
    expect(answer.details.status).toBe("empty");
    expect(answer.text).toContain("No text came back from");
  });

  test("it names the URL above the page and how long the text is", async () => {
    load.mockResolvedValue("Hello there");
    const answer = await call({ url: "https://three.example.com/short" });
    expect(answer.details.chars).toBe(11);
    expect(answer.text).toContain("https://three.example.com/short");
    expect(answer.text).toContain("11 characters");
  });

  test("it takes a bare host as an address over https", async () => {
    load.mockResolvedValue("x");
    const answer = await call({ url: "four.example.com" });
    expect(load).toHaveBeenCalledWith("https://four.example.com/", undefined);
    expect(answer.details.url).toBe("https://four.example.com/");
  });

  test("it refuses something that is not one URL", async () => {
    await expect(call({ url: "not a url at all" })).rejects.toThrow(
      "is not one URL",
    );
    expect(load).not.toHaveBeenCalled();
  });

  test("it refuses a page that is not a web page", async () => {
    await expect(call({ url: "file:///etc/hosts" })).rejects.toThrow(
      "is not a web page",
    );
    expect(load).not.toHaveBeenCalled();
  });

  test("it cuts a long page and says the answer holds only the first part", async () => {
    load.mockResolvedValue("line of the page\n".repeat(2_000));
    const answer = await call({ url: "https://five.example.com/long" });
    expect(answer.details.truncated).toBe(true);
    expect(answer.text).toContain("first 20000 characters");
  });

  test("a second read the same day comes from the reading already kept", async () => {
    load.mockResolvedValue("Kept whole");
    const first = await call({ url: "https://six.example.com/kept" });
    const second = await call({ url: "https://six.example.com/kept" });
    expect(load).toHaveBeenCalledTimes(1);
    expect(first.details.cached).toBe(false);
    expect(second.details.cached).toBe(true);
    expect(second.details.page).toBe("Kept whole");
  });
});