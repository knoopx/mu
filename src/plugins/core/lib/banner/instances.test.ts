import { describe, expect, test } from "bun:test";
import { Type } from "typebox";
import type { BannerBlockSurface } from "../plugin/manifest";
import { planBanners } from "./instances";

const block = (
  id: string,
  settings?: ReturnType<typeof Type.Object>,
): BannerBlockSurface => ({
  id,
  settings,
  content: () => null,
});

const DECLARED: BannerBlockSurface[] = [
  block("header"),
  block(
    "prompts",
    Type.Object({ limit: Type.Optional(Type.Integer({ default: 8 })) }),
  ),
  block("activity"),
  block(
    "changes",
    Type.Object({
      count: Type.Optional(Type.Integer({ minimum: 1, default: 12 })),
      revset: Type.Optional(Type.String({ default: "::" })),
    }),
  ),
];

describe("the banner stack", () => {
  test("an absent setting shows nothing, and says nothing", () => {
    const plan = planBanners(undefined, DECLARED);
    expect(plan.instances).toEqual([]);
    expect(plan.problems).toEqual([]);
  });

  test("an empty list is a choice to show nothing", () => {
    const plan = planBanners([], DECLARED);
    expect(plan.instances).toEqual([]);
    expect(plan.problems).toEqual([]);
  });

  test("the list is the order the blocks stand in", () => {
    const plan = planBanners(["changes", "header"], DECLARED);
    expect(plan.instances.map((instance) => instance.type)).toEqual([
      "changes",
      "header",
    ]);
  });

  test("a schema fills what the reader left out", () => {
    const plan = planBanners(
      [{ banner: "changes", settings: { count: 3 } }],
      DECLARED,
    );
    expect(plan.instances[0]?.settings).toEqual({ count: 3, revset: "::" });
  });

  test("one block can stand twice, each instance with its own settings", () => {
    const plan = planBanners(
      [
        { banner: "changes", settings: { count: 4 } },
        { banner: "changes", settings: { count: 9, revset: "mine()" } },
      ],
      DECLARED,
    );
    expect(plan.problems).toEqual([]);
    expect(plan.instances.map((instance) => instance.settings.count)).toEqual([
      4, 9,
    ]);

    expect(new Set(plan.instances.map((i) => i.key)).size).toBe(2);
  });

  test("an id names an instance so its state has a stable place", () => {
    const plan = planBanners(
      [{ banner: "changes", id: "mine", settings: { revset: "mine()" } }],
      DECLARED,
    );
    expect(plan.instances[0]?.key).toBe("mine");
  });

  test("a name nobody declared is a stated problem, not an empty gap", () => {
    const plan = planBanners(["header", "chagnes"], DECLARED);
    expect(plan.instances.map((instance) => instance.type)).toEqual(["header"]);
    expect(plan.problems[0]).toContain("chagnes");
  });

  test("a wrong type is named where it sits in the list", () => {
    const plan = planBanners(
      ["header", { banner: "changes", settings: { count: "many" } }],
      DECLARED,
    );
    expect(plan.instances).toHaveLength(1);
    expect(plan.problems.join("\n")).toMatch(
      /banners\[1\]\/count must be integer/,
    );
  });

  test("settings for a block that declares none are refused, not ignored", () => {
    const plan = planBanners(
      [{ banner: "header", settings: { limit: 3 } }],
      DECLARED,
    );
    expect(plan.instances).toHaveLength(0);
    expect(plan.problems[0]).toContain("header");
  });

  test("a setting that is not a list shows nothing, and says why", () => {
    const plan = planBanners("changes", DECLARED);
    expect(plan.instances).toEqual([]);
    expect(plan.problems[0]).toContain("is not a list");
  });

  test("an entry that names nothing is one problem, not a crash", () => {
    const plan = planBanners([{}, 7, "header"], DECLARED);
    expect(plan.instances.map((instance) => instance.type)).toEqual(["header"]);
    expect(plan.problems).toHaveLength(2);
  });
});
