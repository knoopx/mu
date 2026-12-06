// The one source a guard reads: the pipeline the `nu` call carries, parsed with
// the pipeline grammar. There is no second tool to map and no path to guess a
// grammar from.
export const NU_SNIPPET_INPUT_KEY = "snippet";

// The name the guardrails store stands under in mu's state folder: one table
// of program decisions, and nothing else.
export const GUARDRAILS_DB_NAME = "guardrails.db";
