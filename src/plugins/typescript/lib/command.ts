import type { ProjectRuntime } from "../../core/lib/packages/runtime";
import { runtimeAt } from "../../core/lib/packages/runtime";
import type { CommandSurface } from "../../core/lib/plugin/manifest";
import { SCRIPT_COMMAND_NAMESPACE, SCRIPT_ICON } from "../constants";
import { readScripts } from "./scripts";
import type { PackageScript } from "../types";

const commandNameOf = (script: PackageScript): string =>
  `${SCRIPT_COMMAND_NAMESPACE}:${script.name}`;

export const scriptCommandOf = (
  runtime: ProjectRuntime,
  script: PackageScript,
): CommandSurface => ({
  name: commandNameOf(script),

  description: script.command,

  icon: SCRIPT_ICON,

  run: runtime.runOf(script.name),
});

export function scriptCommandsOf(root: string): CommandSurface[] {
  const runtime = runtimeAt(root);
  return readScripts(root).map((script) => scriptCommandOf(runtime, script));
}
