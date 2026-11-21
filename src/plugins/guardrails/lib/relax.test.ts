import { describe, expect, test } from "bun:test";

import { domainArmedOf, ruleArmedOf, Relaxations, spendGranted } from "./relax";

describe("a person's stand-down", () => {
  test("a session switch covers the rule it names, and nothing else", () => {
    const held = new Relaxations();
    held.relax("rule", "pkg-npm-i", "session");

    expect(held.ruleOff("pkg-npm-i")).toBe(true);
    expect(held.offFor("packages", "pkg-npm-i")).toBe(true);
    expect(held.offFor("packages", "pkg-npx")).toBe(false);
    expect(held.offFor("processes", "sleep-bare")).toBe(false);
    expect(held.domainOff("packages")).toBe(false);
  });

  test("a session switch over an intent covers every rule in it", () => {
    const held = new Relaxations();
    held.relax("domain", "packages", "session");

    expect(held.domainOff("packages")).toBe(true);
    expect(held.offFor("packages", "pkg-npm-i")).toBe(true);
    expect(held.offFor("processes", "sleep-bare")).toBe(false);
  });

  test("a one-call permit lets one matching call past, then is gone", () => {
    const held = new Relaxations();
    held.relax("rule", "pkg-npm-i", "once");

    expect(held.granted("packages", "pkg-npm-i")).toBe(true);
    expect(held.granted("packages", "pkg-npx")).toBe(false);

    held.spend("packages", "pkg-npm-i");
    expect(held.granted("packages", "pkg-npm-i")).toBe(false);
    expect(held.empty).toBe(true);
  });

  test("two permits ask for two calls, and an intent's permit answers any rule in it", () => {
    const held = new Relaxations();
    held.relax("rule", "pkg-npm-i", "once");
    held.relax("rule", "pkg-npm-i", "once");
    expect(held.list()[0]?.left).toBe(2);

    held.spend("packages", "pkg-npm-i");
    expect(held.granted("packages", "pkg-npm-i")).toBe(true);

    held.relax("domain", "processes", "once");
    held.spend("processes", "sleep-bare");
    expect(held.granted("processes", "sleep-bare")).toBe(false);
    expect(held.granted("packages", "pkg-npm-i")).toBe(true);
  });

  test("a permit is not a switch: the row's Enter cannot take it back", () => {
    const held = new Relaxations();
    held.relax("rule", "pkg-npm-i", "once");

    expect(held.endSession("rule", "pkg-npm-i")).toBe(false);
    expect(held.granted("packages", "pkg-npm-i")).toBe(true);
  });

  test("the row's Enter ends the session's stand-down, and says it did", () => {
    const held = new Relaxations();
    held.relax("domain", "packages", "session");

    expect(held.endSession("domain", "packages")).toBe(true);
    expect(held.domainOff("packages")).toBe(false);
    expect(held.endSession("domain", "packages")).toBe(false);
  });

  test("the rows the panel counts name the scope they were granted for", () => {
    const held = new Relaxations();
    held.relax("rule", "pkg-npm-i", "session");
    held.relax("domain", "processes", "once");
    held.relax("domain", "processes", "once");

    const rows = held.list();
    expect(rows).toHaveLength(2);
    expect(rows).toContainEqual({
      kind: "rule",
      name: "pkg-npm-i",
      scope: "session",
      left: -1,
    });
    expect(rows).toContainEqual({
      kind: "domain",
      name: "processes",
      scope: "once",
      left: 2,
    });

    held.clear();
    expect(held.list()).toEqual([]);
    expect(held.empty).toBe(true);
  });
});

// The store's own rows and a person's stand-down answer one call's question
// together, and the guardrails panel, the tools and the tests all ask it here.
describe("what a row and a stand-down answer together", () => {
  test("a domain stands while its row is armed and no answer switched it off", () => {
    const held = new Relaxations();

    expect(domainArmedOf(held, true, "packages")).toBe(true);
    // A domain the store has no row for yet is armed.
    expect(domainArmedOf(held, undefined, "packages")).toBe(true);
    expect(domainArmedOf(held, false, "packages")).toBe(false);

    held.relax("domain", "packages", "session");
    expect(domainArmedOf(held, true, "packages")).toBe(false);
    expect(domainArmedOf(held, true, "processes")).toBe(true);
  });

  test("a rule stands under a standing domain, and falls with it", () => {
    const held = new Relaxations();

    expect(ruleArmedOf(held, true, true, "pkg-npm-i")).toBe(true);
    // A rule with no row yet is armed.
    expect(ruleArmedOf(held, true, undefined, "pkg-npm-i")).toBe(true);
    expect(ruleArmedOf(held, false, true, "pkg-npm-i")).toBe(false);
    expect(ruleArmedOf(held, true, false, "pkg-npm-i")).toBe(false);

    held.relax("rule", "pkg-npm-i", "session");
    expect(ruleArmedOf(held, true, true, "pkg-npm-i")).toBe(false);
    expect(ruleArmedOf(held, true, true, "pkg-npx")).toBe(true);
  });

  test("a released call spends one permit per hit, and says whether any went", () => {
    const held = new Relaxations();
    held.relax("rule", "pkg-npm-i", "once");

    expect(
      spendGranted(held, [{ domain: "packages", ruleId: "pkg-npm-i" }]),
    ).toBe(true);
    // The permit is gone, so a second batch asks the person again.
    expect(
      spendGranted(held, [{ domain: "packages", ruleId: "pkg-npm-i" }]),
    ).toBe(false);

    held.relax("domain", "processes", "once");
    // Two hits, one of them unpermitted: the batch still spends, and once.
    expect(
      spendGranted(held, [
        { domain: "packages", ruleId: "pkg-npx" },
        { domain: "processes", ruleId: "sleep-bare" },
      ]),
    ).toBe(true);
    expect(held.granted("processes", "sleep-bare")).toBe(false);
  });
});
