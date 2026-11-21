import { turn } from "../../core/lib/files/projectWalk";
import { writeTextFile } from "../../core/lib/files/textFile";
import { applyEdits, type TextEdit } from "./edits";
import { stillParses } from "./parse";
import type { SourceFile } from "./parse";
import type { SourceLanguage } from "../../core/lib/languages/languages";

export interface FilePlan {
  path: string;
  absolute: string;
  language: SourceLanguage;
  text: string;
  edits: TextEdit[];
  sites: number;
  note: string;
}

export interface FileOutcome {
  file: string;
  sites: number;
  note: string;
  error: string;
}

export interface PlanOutcome {
  written: FileOutcome[];
  refused: FileOutcome[];
}

export const planOf = (
  file: SourceFile,
  edits: readonly TextEdit[],
  sites: number,
  note: string,
): FilePlan => ({
  path: file.path,
  absolute: file.absolute,
  language: file.language,
  text: file.text,
  edits: [...edits],
  sites,
  note,
});

// Nothing is written until the new text parses as cleanly as the old, and a
// file that fails that bar is named in the answer rather than left broken.
export async function applyPlans(
  plans: readonly FilePlan[],
): Promise<PlanOutcome> {
  const written: FileOutcome[] = [];
  const refused: FileOutcome[] = [];

  for (const plan of plans) {
    const outcome: FileOutcome = {
      file: plan.path,
      sites: plan.sites,
      note: plan.note,
      error: "",
    };

    const made = applyEdits(plan.text, plan.edits);
    if (!made.ok) {
      refused.push({ ...outcome, error: made.error });
      continue;
    }

    if (made.text === plan.text) continue;

    if (!(await stillParses(plan.language, plan.text, made.text))) {
      refused.push({
        ...outcome,
        error:
          "the text the changes make no longer parses, so the file was left as it was",
      });
      continue;
    }

    const failed = await writeTextFile(plan.absolute, made.text);
    if (failed !== "") {
      refused.push({
        ...outcome,
        error: `the file could not be written: ${failed}`,
      });
      continue;
    }

    written.push(outcome);
    await turn();
  }

  return { written, refused };
}
