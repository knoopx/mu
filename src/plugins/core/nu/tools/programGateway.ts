// The last inch of the door a caret call walks through.
//
// The guardrails plugin owns the decision about a program outside mu: it reads
// the pipeline, puts every program the caret names to the person as allow or
// block — this time, this session, permanently — and writes the answer down. By
// the time the interpreter reaches a program that decision has been made for this
// call, and this file only spends it, one program at a time.
//
// It fails closed. A program standing with no clearance for this call does not
// start — not when the guard had nothing to say, not when the grammar failed to
// load, not when the pipeline was too strange for a rule. The absence of a
// decision is a block, and the block says so.
import { NuError } from "../commands/api";
import { takeGuardRelease } from "../lib/guardRelease";
import { appStarter, type ProgramStarter } from "../lib/program";

/** The starter the tool hands a snippet: cleared by the guard, then started. */
export function programStarterFor(
  toolCallId: string,
  starter: ProgramStarter = appStarter,
): ProgramStarter {
  return async (asked, signal) => {
    if (!takeGuardRelease(toolCallId, asked.command))
      throw new NuError(
        `^${asked.command} was not cleared for this call`,
        "the guardrails gate decides what a caret may start: the person at the window answers allow or block, for this time, this session or permanently, and a program with no answer standing for it stays stopped",
      );
    return starter(asked, signal);
  };
}
