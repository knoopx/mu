import type { IconName } from "adwaita-gpuix";

export const PI_TOOL_NAMES: readonly string[] = [
  "read",
  "bash",
  "edit",
  "write",
  "codemode",
  "grep",
  "find",
  "ls",
];

export const PI_UNDRAWN_TOOL_NAMES: readonly string[] = ["powershell"];

export const BUILT_IN_TOOL_ICONS: Record<string, IconName> = {
  read: "description",
  bash: "terminal",
  edit: "editDocument",
  write: "noteAdd",
  grep: "search",
  find: "folder",
  ls: "folderOpen",
};

export const DEFAULT_TOOL_ICON: IconName = "terminal";
