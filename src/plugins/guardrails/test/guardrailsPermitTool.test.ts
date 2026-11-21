import { afterEach, describe, expect, mock, test } from "bun:test";

import { askStore } from "../../interaction/lib/store";
import {
  PANEL_RULES,
  guardrailsStub,
  stubGuardrails,
} from "../../../../test/fixtures/guardrails";

mock.module("../lib/store", () => ({ guardrailsStore: guardrailsStub }));

import { requestPermit } from "../tools/guardrailsPermit";

const RULE = "pkg-npm";
const DOMAIN = "package-manager";

const armed = (): boolean => guardrailsStub.isRuleArmed(DOMAIN, RULE);

const asked = async (
  params: { target: string; reason: string; scope?: string },
  answer: () => void,
) => {
  const release = askStore.mountUi();
  const running = requestPermit(params, undefined, undefined);
  await Promise.resolve();
  answer();
  const result = await running;
  release();
  return result;
};

afterEach(() => {
  guardrailsStub.clearHits();
});

describe("the agent asking for a release", () => {
  test("with no question box in the composer, nothing stands down", async () => {
    stubGuardrails(PANEL_RULES);
    const result = await requestPermit(
      { target: RULE, reason: "the release script is npm-only" },
      undefined,
      undefined,
    );

    expect(result.details.status).toBe("failed");
    expect(result.details.note).toContain("no guardrail stands down");
    expect(armed()).toBe(true);
    expect(askStore.getSnapshot().request).toBeNull();
  });

  test("a name that is not in the store is refused before a person is bothered", async () => {
    stubGuardrails(PANEL_RULES);
    const result = await requestPermit(
      { target: "no-such-rule", reason: "because" },
      undefined,
      undefined,
    );

    expect(result.details.status).toBe("failed");
    expect(result.details.note).toContain("guardrails-list");
    expect(askStore.getSnapshot().request).toBeNull();
  });

  test("a rule that already stands down asks nothing", async () => {
    stubGuardrails(PANEL_RULES);
    guardrailsStub.relax("rule", RULE, "session");

    const result = await requestPermit(
      { target: RULE, reason: "again" },
      undefined,
      undefined,
    );

    expect(result.details.status).toBe("empty");
    expect(result.details.note).toContain("Run the call again");
    expect(askStore.getSnapshot().request).toBeNull();
  });

  test("the person's session choice stands the rule down without writing a row", async () => {
    stubGuardrails(PANEL_RULES);
    expect(armed()).toBe(true);

    const result = await asked(
      { target: RULE, reason: "this repo is npm-only", scope: "this session" },
      () =>
        askStore.answer({ kind: "selection", selections: ["This session"] }),
    );

    expect(result.details.status).toBe("ok");
    expect(result.details.scope).toBe("this session");
    expect(result.details.note).toContain("Run the call again");
    expect(armed()).toBe(false);
    expect(guardrailsStub.getSnapshot().relaxed).toEqual([
      { kind: "rule", name: RULE, scope: "session", left: -1 },
    ]);
    expect(
      guardrailsStub.getSnapshot().rules.find((rule) => rule.id === RULE)
        ?.armed,
    ).toBe(true);
  });

  test("the panel's Enter puts the session's stand-down back", async () => {
    stubGuardrails(PANEL_RULES);
    await asked({ target: RULE, reason: "one npm run" }, () =>
      askStore.answer({ kind: "selection", selections: ["This session"] }),
    );
    expect(armed()).toBe(false);

    expect(guardrailsStub.toggleRule(RULE)).toContain("stand-down ended");
    expect(armed()).toBe(true);
  });

  test("closing the question leaves the guardrail armed and says so to the agent", async () => {
    stubGuardrails(PANEL_RULES);
    const result = await asked({ target: RULE, reason: "one npm run" }, () =>
      askStore.cancel(),
    );

    expect(result.details.status).toBe("empty");
    expect(result.details.scope).toBe("");
    expect(result.details.note).toContain("Do not ask again for the same call");
    expect(armed()).toBe(true);
  });

  test("the person's own words come back to the agent, and stand nothing down", async () => {
    stubGuardrails(PANEL_RULES);
    const result = await asked({ target: RULE, reason: "one npm run" }, () =>
      askStore.answer({ kind: "freeform", text: "only inside the sandbox" }),
    );

    expect(result.details.status).toBe("empty");
    expect(result.details.words).toBe("only inside the sandbox");
    expect(result.details.note).toContain("only inside the sandbox");
    expect(armed()).toBe(true);
  });

  test("a one-call choice is a permit, not a switch", async () => {
    stubGuardrails(PANEL_RULES);
    const result = await asked(
      { target: RULE, reason: "one npm run", scope: "this time" },
      () => askStore.answer({ kind: "selection", selections: ["This time"] }),
    );

    expect(result.details.scope).toBe("this time");
    expect(armed()).toBe(true);
    expect(guardrailsStub.granted(DOMAIN, RULE)).toBe(true);

    const again = await asked({ target: RULE, reason: "one more" }, () =>
      askStore.cancel(),
    );
    expect(again.details.note).toContain("still unspent");
  });
});
