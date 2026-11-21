import { relative, resolve } from "node:path";

import { within } from "../../core/lib/checks/run";
import type { Linter } from "../../core/lib/checks/types";
import { extensionOf } from "../../core/lib/files/extension";
import type { Finding } from "../../core/lib/lenses/findings";
import { findingOf } from "../../core/lib/lenses/findings";
import {
  MAX_REPORT_LINES,
  TSC_ARGS,
  TSC_BINARY,
  TSC_BUDGET_MS,
  TSC_CONFIG_ARGS,
  TSC_CONFIG_TIMEOUT_MS,
  TSC_FILE_TIMEOUT_MS,
  TYPEABLE,
} from "../constants";
import {
  aliasesOf,
  declarationsOf,
  explains,
  flagsOf,
  isTypedProject,
  optionsOf,
} from "./config";

const MISSING_MODULE = /Cannot find module '([^']+)'/;

/** tsc's own line: one finding to a line, place, code and sentence kept. */
function printOf(finding: Finding): string {
  const code = finding.code === "" ? "" : ` ${finding.code}`;
  return `${finding.file}(${finding.line},${finding.column}): ${finding.severity}${code}: ${finding.message}`;
}

/**
 * The findings one file caused. A finding in another file belongs to that
 * file's own check, and a module the project's `paths` answers is not missing.
 */
export function findingsOf(
  text: string,
  file: string,
  cwd: string,
  aliases: readonly string[],
): Finding[] {
  const target = resolve(cwd, file);
  const kept: Finding[] = [];

  for (const line of text.split("\n")) {
    const finding = findingOf(line.trim());
    if (finding === null) continue;
    if (resolve(cwd, finding.file) !== target) continue;

    const missing = MISSING_MODULE.exec(finding.message);
    if (missing !== null && explains(missing[1] ?? "", aliases)) continue;

    kept.push(finding);
  }

  return kept;
}

export const tscLinter: Linter = {
  id: "tsc",

  handles: (path) => TYPEABLE.includes(extensionOf(path)),

  async lint(files, cwd, run) {
    if (!isTypedProject(cwd)) return null;

    const shown = await run(
      TSC_BINARY,
      TSC_CONFIG_ARGS,
      cwd,
      TSC_CONFIG_TIMEOUT_MS,
    ).catch(() => null);
    if (shown === null || shown.missing || shown.timedOut) return null;
    if (shown.code !== 0) return null;

    const options = optionsOf(shown.text);
    const flags = flagsOf(options);
    const declarations = declarationsOf(shown.text);
    const aliases = aliasesOf(options);

    const settled = await within(
      Promise.all(
        files.map((file) =>
          run(
            TSC_BINARY,
            [...TSC_ARGS, ...flags, ...declarations, file],
            cwd,
            TSC_FILE_TIMEOUT_MS,
          ).catch(() => null),
        ),
      ),
      TSC_BUDGET_MS,
    );
    if (settled.over) return null;

    const reports: string[] = [];
    for (const [index, outcome] of settled.value.entries()) {
      if (outcome === null) continue;
      if (outcome.missing || outcome.timedOut) continue;
      if (outcome.code === 0) continue;

      const file = files[index] ?? "";
      const findings = findingsOf(outcome.text, file, cwd, aliases).slice(
        0,
        MAX_REPORT_LINES,
      );
      if (findings.length === 0) continue;

      const named = relative(cwd, file) || file;
      reports.push(
        `${TSC_BINARY} ${TSC_ARGS.join(" ")} ${named} reported:\n${findings.map(printOf).join("\n")}`,
      );
    }

    if (reports.length === 0) return null;
    return reports.join("\n\n");
  },
};
