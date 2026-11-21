import type {
  ExtensionAPI,
  ExtensionFactory,
  ToolResultEvent,
  ToolResultEventResult,
} from "@earendil-works/pi-coding-agent";

import { detailRecord } from "../agent/toolDetails";
import { DIAGNOSTICS_FIELD, findingsOfText } from "../lenses/findings";
import { runCheck } from "./run";
import { checkSwitches } from "./switches";
import type { Checker, CheckSources, WrittenCall } from "./types";
import { touchedPaths, writesAFile } from "./written";

const callOf = (event: ToolResultEvent): WrittenCall => ({
  toolName: event.toolName,
  input: event.input,
  details: event.details,
});

export async function withChecks(
  event: ToolResultEvent,
  cwd: string,
  sources: CheckSources,
  run: Checker = runCheck,
): Promise<ToolResultEventResult | undefined> {
  if (!writesAFile(event.toolName)) return undefined;
  if (event.isError) return undefined;

  const files = touchedPaths(callOf(event), cwd);

  for (const formatter of sources.formatters) {
    const mine = files.filter((path) => formatter.handles(path));
    if (mine.length === 0) continue;
    await formatter.format(mine, cwd, run).catch(() => undefined);
  }

  const reports: string[] = [];
  for (const linter of sources.linters) {
    const mine = files.filter((path) => linter.handles(path));
    if (mine.length === 0) continue;
    const report = await linter.lint(mine, cwd, run).catch(() => null);
    if (report !== null && report.trim() !== "") reports.push(report);
  }
  if (reports.length === 0) return undefined;

  const report = reports.join("\n\n");
  return {
    content: [...event.content, { type: "text", text: report }],
    details: {
      ...(detailRecord(event.details) ?? {}),
      [DIAGNOSTICS_FIELD]: findingsOfText(report),
    },
  };
}

export const checksExtension =
  (sources: () => CheckSources): ExtensionFactory =>
  (pi: ExtensionAPI) => {
    pi.on("session_start", (_event, ctx) => {
      checkSwitches.startFrom();
    });

    pi.on("tool_result", async (event, ctx) => {
      if (ctx.signal?.aborted) return undefined;
      return withChecks(event, ctx.cwd, sources());
    });
  };
