import type { IconName } from "adwaita-gpuix";



export const PI_TOOL_NAMES: readonly string[] = [];












export const PI_REFUSED_TOOL_NAMES: readonly string[] = [
  "powershell",
  "bash",
  "codemode",
  "read",
  "grep",
  "find",
  "ls",
];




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
