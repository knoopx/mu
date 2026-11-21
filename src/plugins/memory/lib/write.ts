import type { AgentToolResult } from "@earendil-works/pi-coding-agent";

import { toolResult } from "../../core/lib/agent/toolText";
import type { MemoryFigure, ReadScope } from "../types";
import { writeAnswerOf } from "./answer";
import { figureFrom } from "./params";
import { memoryStore, type WriteOutcome } from "./store";

export type RefusalAdvice = (refused: WriteOutcome) => string;

export function writeResultOf(
  outcome: WriteOutcome,
  verb: MemoryFigure["kind"],
  scope: ReadScope,
  advice: RefusalAdvice = () => "",
  extra: Partial<MemoryFigure> = {},
): AgentToolResult<MemoryFigure> {
  const figure = figureFrom(outcome, verb, scope, memoryStore.counts(), extra);

  if (outcome.status !== "ok")
    return toolResult(`${outcome.error}${advice(outcome)}`, figure);

  return toolResult(writeAnswerOf(figure), figure);
}
