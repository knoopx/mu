import { describe, expect, test } from "vitest";

import { chartRenderCommand } from "./chartRender";

interface Answer {
  text: string;
  details: Record<string, unknown>;
}

const call = async (params: Record<string, unknown>): Promise<Answer> => {
  const result = await chartRenderCommand.execute(
    "call",
    params as never,
    undefined,
    undefined,
    {} as never,
  );

  return {
    text: result.content
      .map((part) => (part.type === "text" ? part.text : ""))
      .join("\n"),
    details: result.details as unknown as Record<string, unknown>,
  };
};

describe("the call that draws the plot", () => {
  test("the answer carries the whole plot, so the pane can read it back", async () => {
    const answer = await call({
      points: [
        ["Mon", 96],
        ["Tue", 631],
      ],
      caption: "runs per day",
    });

    expect(answer.details.status).toBe("ok");
    expect(answer.text).toContain("Mon 96");
    expect(answer.details.caption).toBe("runs per day");
  });

  test("the answer states the plot the last call drew, and no older one", async () => {
    await call({ points: [["Mon", 96]] });
    const second = await call({ points: [["Tue", 631]] });

    expect(second.details.plotted).toBe(1);
    const points = second.details.points as { label: string }[];
    expect(points[0]?.label).toBe("Tue");
  });

  test("points that plotted nothing are answered as an empty plot", async () => {
    const answer = await call({ points: [] });

    expect(answer.details.status).toBe("empty");
  });
});
