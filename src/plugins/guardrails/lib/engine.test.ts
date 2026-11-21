import { describe, expect, test } from "bun:test";

import { blockReasonOf, evaluateToolCall, warmGuardrails } from "./engine";
import { registerGuardrailRules } from "./rules";
import { guardrailsStore } from "./store";
import type { GuardrailRule } from "../types";

const PERMITTED: GuardrailRule = {
  id: "test-permit-rule",
  domain: "command-habits",
  language: "bash",
  message: "Run the suite through the project script.",
  query: "(program) @root",
  capture: "root",
  filters: [{ regex: "^bun[ \\t]+test", capture: "$" }],
  tools: ["bash"],
};

const STANDING: GuardrailRule = {
  id: "test-standing-rule",
  domain: "command-habits",
  language: "bash",
  message: "Never pipe a suite into a pager.",
  query: "(program) @root",
  capture: "root",
  filters: [{ regex: "^bun[ \\t]+test", capture: "$" }],
  tools: ["bash"],
};

const callAt = (at: number) => ({
  toolName: "bash",
  toolCallId: `call-${String(at)}`,
  input: { command: "bun test src/lib/x.test.ts" },
});

describe("the call a person released", () => {
  test("the block reason names the way to ask", async () => {
    registerGuardrailRules([PERMITTED]);
    await warmGuardrails();

    const stopped = await evaluateToolCall(callAt(1));
    const primary = stopped.primary;
    expect(primary, "the rule stopped nothing").not.toBeNull();
    expect(primary?.blocked).toBe(true);
    expect(blockReasonOf(primary!)).toContain("guardrails-permit");
    expect(blockReasonOf(primary!)).toContain("test-permit-rule");
  });

  test("a one-call permit lets one matching call past, and the next call is stopped again", async () => {
    registerGuardrailRules([PERMITTED]);
    await warmGuardrails();

    guardrailsStore.relax("rule", PERMITTED.id, "once");

    const released = await evaluateToolCall(callAt(2));
    expect(released.primary).toBeNull();
    expect(released.hits[0]?.blocked).toBe(false);
    expect(released.hits[0]?.released).toBe("once");

    const spent = await evaluateToolCall(callAt(3));
    expect(spent.primary?.ruleId).toBe(PERMITTED.id);
    expect(spent.hits[0]?.released).toBeUndefined();
  });

  test("a session stand-down releases every matching call, and a new session brings the rule back", async () => {
    registerGuardrailRules([PERMITTED]);
    await warmGuardrails();

    guardrailsStore.noteSession("session-a");
    guardrailsStore.relax("rule", PERMITTED.id, "session");
    expect(guardrailsStore.isRuleArmed(PERMITTED.domain, PERMITTED.id)).toBe(
      false,
    );

    const first = await evaluateToolCall(callAt(4));
    expect(first.primary).toBeNull();
    expect(first.hits[0]?.blocked).toBe(false);
    expect(first.hits[0]?.released).toBeUndefined();

    const second = await evaluateToolCall(callAt(5));
    expect(second.primary).toBeNull();

    guardrailsStore.noteSession("session-b");
    expect(guardrailsStore.isRuleArmed(PERMITTED.domain, PERMITTED.id)).toBe(
      true,
    );
    const stopped = await evaluateToolCall(callAt(6));
    expect(stopped.primary?.ruleId).toBe(PERMITTED.id);
  });

  test("a permit for one rule leaves a call another rule stops blocked, and stays held", async () => {
    registerGuardrailRules([PERMITTED, STANDING]);
    await warmGuardrails();

    guardrailsStore.relax("rule", PERMITTED.id, "once");

    const stopped = await evaluateToolCall(callAt(7));
    expect(stopped.primary?.ruleId).toBe(STANDING.id);
    expect(
      stopped.hits.find((hit) => hit.ruleId === PERMITTED.id)?.released,
    ).toBe("once");

    const again = await evaluateToolCall(callAt(8));
    expect(again.primary?.ruleId).toBe(STANDING.id);
    expect(
      again.hits.find((hit) => hit.ruleId === PERMITTED.id)?.released,
    ).toBe("once");

    registerGuardrailRules([PERMITTED]);
    const spent = await evaluateToolCall(callAt(9));
    expect(
      spent.primary,
      "the block the other rule left behind spent the permit",
    ).toBeNull();
  });
});
