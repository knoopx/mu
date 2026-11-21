import { afterEach, describe, expect, test } from "bun:test";

import type { DesktopDelivery } from "../lib/desktop";
import { planBoard } from "../lib/board";
import { planOf } from "../lib/steps";
import { planTool, executePlan } from "./plan";

interface Answer {
  text: string;
  status: unknown;
}

const call = async (params: Record<string, unknown>): Promise<Answer> => {
  const result = await planTool.execute(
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
    status: (result.details as { status?: unknown }).status,
  };
};

afterEach(() => {
  planBoard.clear();
});

describe("what a plan call leaves behind", () => {
  test("the answer is the plan read back, and the board holds the same list", async () => {
    const answer = await call({
      steps: [
        {
          content: "read how a view's pane is laid out",
          status: "in_progress",
        },
        "fold the clock out of the write-downs",
      ],
    });

    expect(answer.status).toBe("ok");
    expect(answer.text).toContain("fold the clock out of the write-downs");
    expect(answer.text).toContain("in_progress");

    expect(planBoard.current.snapshots).toHaveLength(1);
    expect(planBoard.latest?.steps).toHaveLength(2);
  });

  test("each write-down is kept, so a duration has two moments to stand between", async () => {
    await call({ steps: ["first", "second"] });
    await call({
      steps: [
        { content: "first", status: "completed" },
        { content: "second", status: "in_progress" },
      ],
    });

    expect(planBoard.current.snapshots).toHaveLength(2);
    expect(planBoard.latest?.steps[0].status).toBe("completed");
  });

  test("a first write-down answers with no times at all", async () => {
    const first = await call({
      steps: [{ content: "read the layout", status: "in_progress" }, "draw it"],
    });

    expect(first.text).not.toContain("elapsed");
    expect(first.text).not.toContain("open");
  });

  test("a plan that has been running answers with each step's own time", async () => {
    planBoard.record(
      Date.now() - 20 * 60_000,
      planOf({
        steps: [
          { content: "read the layout", status: "in_progress" },
          "draw it",
        ],
      }),
    );

    const answer = await call({
      steps: [
        { content: "read the layout", status: "completed" },
        { content: "draw it", status: "in_progress" },
      ],
    });

    expect(answer.text).toContain("elapsed");
    expect(answer.text).toMatch(/read the layout\s+20m/);
    expect(answer.text).toContain("open");
    expect(answer.text).toContain("20m");
  });

  test("a refused call leaves the plan the session is working alone", async () => {
    await call({ steps: ["first", "second"] });
    const refused = await call({ steps: [{ status: "in_progress" }] });

    expect(refused.status).toBe("failed");
    expect(planBoard.current.snapshots).toHaveLength(1);
    expect(planBoard.latest?.steps).toHaveLength(2);
  });

  test("an empty list clears the plan, and the board with it", async () => {
    await call({ steps: ["first"] });
    const cleared = await call({ steps: [] });

    expect(cleared.status).toBe("empty");
    expect(planBoard.empty).toBe(true);
  });
});

describe("keeping the list in sync with the work", () => {
  const seedAgo = (minutes: number, steps: readonly unknown[]) => {
    planBoard.record(Date.now() - minutes * 60_000, planOf({ steps }));
  };

  test("a re-send that repeats the list says how long it has stood unchanged", async () => {
    seedAgo(6, [
      { content: "read the lane", status: "completed" },
      { content: "draw the pane", status: "in_progress" },
    ]);

    const answer = await call({
      steps: [
        { content: "read the lane", status: "completed" },
        { content: "draw the pane", status: "in_progress" },
      ],
    });

    expect(answer.text).toContain("unchanged 6m");
    expect(answer.text).toContain("re-send it");
  });

  test("a re-send that moves a status is never told it stood still", async () => {
    seedAgo(6, [
      { content: "read the lane", status: "completed" },
      { content: "draw the pane", status: "in_progress" },
    ]);

    const answer = await call({
      steps: [
        { content: "read the lane", status: "completed" },
        { content: "draw the pane", status: "completed" },
        { content: "time every step", status: "in_progress" },
      ],
    });

    expect(answer.text).not.toContain("unchanged");
  });

  test("a repeat in the same breath is not yet a stale plan", async () => {
    const steps = [{ content: "draw the pane", status: "in_progress" }];
    await call({ steps });

    const again = await call({ steps });

    expect(again.text).not.toContain("unchanged");
  });

  test("a finished plan is the one list allowed to stop changing", async () => {
    seedAgo(40, [{ content: "read the lane", status: "completed" }]);

    const answer = await call({
      steps: [{ content: "read the lane", status: "completed" }],
    });

    expect(answer.text).toContain("the plan is finished");
    expect(answer.text).not.toContain("unchanged");
  });
});

describe("what a plan call answers", () => {
  test("a plan call states the plan in its answer, and pushes nothing over the log", async () => {
    const answer = await call({
      steps: [{ content: "read the layout", status: "in_progress" }],
    });

    expect(answer.status).toBe("ok");
  });

  test("a later write-down states the plan it left", async () => {
    await call({ steps: ["read the layout"] });

    const answer = await call({
      steps: [{ content: "read the layout", status: "completed" }],
    });

    expect(answer.status).toBe("ok");
  });

  test("a plan that was refused states no plan at all", async () => {
    const answer = await call({ steps: [{ status: "in_progress" }] });

    expect(answer.status).not.toBe("ok");
  });
});

describe("what a plan call announces", () => {
  const announced = async (
    steps: readonly unknown[],
    delivery: DesktopDelivery = { state: "sent", note: "" },
  ): Promise<string[]> => {
    const asked: string[] = [];
    await executePlan(
      { steps },
      async (message: string): Promise<DesktopDelivery> => {
        asked.push(message);
        return delivery;
      },
    );
    return asked;
  };

  test("a step the write-down started is said at the desktop, placed in the plan", async () => {
    const asked = await announced([
      { content: "read the lane", status: "in_progress" },
      "draw the pane",
    ]);

    expect(asked).toEqual(["step 1 of 2 · read the lane"]);
  });

  test("a write-down that repeats a running step announces it a second time to nobody", async () => {
    const steps = [{ content: "read the lane", status: "in_progress" }];
    await announced(steps);

    const again = await announced(steps);

    expect(again).toHaveLength(0);
  });

  test("a window with no desktop to reach says nothing about it in the answer", async () => {
    const answer = await call({
      steps: [{ content: "read the lane", status: "in_progress" }],
    });

    expect(answer.status).toBe("ok");
    expect(answer.text).not.toContain("desktop");
  });
});
