import { GUARDED_COMMAND_TOOLS, GUARDED_FILE_TOOLS } from "../constants";
import {
  COMMAND_INPUT_KEYS,
  FILE_TEXT_INPUT_KEYS,
  PATH_INPUT_KEYS,
} from "../../core/lib/agent/toolInput";
import type {
  GuardrailEvaluation,
  GuardrailFixture,
  GuardrailHit,
} from "../types";
import { blockReasonOf, evaluateToolCall } from "./engine";

const fixtureToolOf = (fixture: GuardrailFixture): string =>
  fixture.event.toolName ?? "bash";

const fixtureKeyOf = (fixture: GuardrailFixture): string => {
  const input = fixture.event.input ?? {};
  const tool = fixtureToolOf(fixture);
  const keys = GUARDED_FILE_TOOLS.includes(tool)
    ? FILE_TEXT_INPUT_KEYS
    : COMMAND_INPUT_KEYS;
  for (const key of keys) {
    const value = input[key];
    if (typeof value === "string" && value.trim() !== "") return key;
  }
  return keys[0] ?? "command";
};

const fixtureSubjectOf = (fixture: GuardrailFixture): string => {
  const value = (fixture.event.input ?? {})[fixtureKeyOf(fixture)];
  return typeof value === "string" ? (value.split("\n")[0] ?? "") : "";
};

const fixtureFieldOf = (fixture: GuardrailFixture): string =>
  fixtureKeyOf(fixture);

function fixtureShapeError(fixture: GuardrailFixture): string {
  if (fixture.id.trim() === "") return "fixture id is empty";
  if (fixture.expected === undefined)
    return `fixture ${fixture.id} has no expected`;
  if (typeof fixture.expected.block !== "boolean")
    return `fixture ${fixture.id} needs expected.block to be true or false`;
  const tool = fixtureToolOf(fixture);
  const input = fixture.event.input ?? {};
  if (GUARDED_COMMAND_TOOLS.includes(tool)) {
    const command = input["command"] ?? input["cmd"];
    if (typeof command !== "string")
      return `fixture ${fixture.id} is a ${tool} call with no input.command`;
    return "";
  }
  if (GUARDED_FILE_TOOLS.includes(tool)) {
    const path = PATH_INPUT_KEYS.map((key) => input[key]).find(
      (value) => typeof value === "string" && value.trim() !== "",
    );
    if (path === undefined)
      return `fixture ${fixture.id} is a ${tool} call with no input.path — the path names the grammar`;
    const text = FILE_TEXT_INPUT_KEYS.map((key) => input[key]).find(
      (value) => typeof value === "string" && value.trim() !== "",
    );
    if (text === undefined)
      return `fixture ${fixture.id} is a ${tool} call with no ${FILE_TEXT_INPUT_KEYS.join("/")} text`;
    return "";
  }
  return "";
}

export interface GuardrailFixtureResult {
  domain: string;
  id: string;
  want: boolean;
  got: boolean;
  status: "PASS" | "FAIL";
  detail: string;
  engineMs: number;
  command: string;
  field: string;
}

interface FixtureReading {
  domain: string;
  command: string;
  field: string;
}

const verdict = (
  fixture: GuardrailFixture,
  read: FixtureReading,
  got: boolean,
  status: "PASS" | "FAIL",
  detail: string,
  engineMs: number,
): GuardrailFixtureResult => ({
  domain: read.domain,
  id: fixture.id,
  want: fixture.expected.block,
  got,
  status,
  detail,
  engineMs,
  command: read.command,
  field: read.field,
});

interface EngineAnswer {
  match: GuardrailHit | null;
  armed: boolean;
  got: boolean;
}

function answerOf(outcome: GuardrailEvaluation): EngineAnswer {
  const match = outcome.primary ?? outcome.hits[0] ?? null;
  return { match, armed: outcome.primary !== null, got: match !== null };
}

const disagreementOf = (
  answer: EngineAnswer,
  outcome: GuardrailEvaluation,
): string =>
  answer.match !== null
    ? `matched by ${answer.match.ruleId ?? "?"}${answer.armed ? "" : " (disarmed)"} — the suite wants it released`
    : `released by ${outcome.skip ?? "no rule"} — the suite wants it blocked`;

function wordingFault(
  fixture: GuardrailFixture,
  match: GuardrailHit | null,
): string {
  const wants = fixture.expected.reason_contains;
  if (wants === undefined || match === null) return "";
  return blockReasonOf(match).includes(wants) ? "" : `reason lacks "${wants}"`;
}

const disarmedNote = (answer: EngineAnswer): string =>
  answer.got && !answer.armed
    ? `${answer.match?.domain ?? "?"} is disarmed — the rule matched, the app would release it`
    : "";

export async function runFixture(
  fixture: GuardrailFixture,
): Promise<GuardrailFixtureResult> {
  const read: FixtureReading = {
    domain: fixture.domain ?? "bash",
    field: fixtureFieldOf(fixture),
    command: fixtureSubjectOf(fixture),
  };
  const shape = fixtureShapeError(fixture);
  if (shape !== "") return verdict(fixture, read, false, "FAIL", shape, 0);

  const outcome = await evaluateToolCall({
    toolName: fixtureToolOf(fixture),
    toolCallId: fixture.event.toolCallId ?? fixture.id,
    input: fixture.event.input ?? {},
  });
  const answer = answerOf(outcome);
  const ms = outcome.engineMs;

  if (answer.got !== fixture.expected.block)
    return verdict(
      fixture,
      read,
      answer.got,
      "FAIL",
      disagreementOf(answer, outcome),
      ms,
    );

  const wording = wordingFault(fixture, answer.match);
  if (wording !== "")
    return verdict(fixture, read, answer.got, "FAIL", wording, ms);

  return verdict(fixture, read, answer.got, "PASS", disarmedNote(answer), ms);
}
