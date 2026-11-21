import type { IconName } from "adwaita-gpuix";

// pi hands this build nothing of its own. The list is empty, so the only tools
// named as core are the ones mu's plugins register, `nu` among them.
export const PI_TOOL_NAMES: readonly string[] = [];

// pi registers these, or defaults to them, and this build refuses them: they are
// kept out of the active set however a session asks for tools. Every name sits
// here rather than being left out of the list above, so a session that asks pi
// for its defaults, or names one of them itself, still does not get it. A line
// the person wants run goes through the shell panel, and an answer shaped across
// several calls goes through `nu`.
export const PI_REFUSED_TOOL_NAMES: readonly string[] = [
  "powershell",
  "bash",
  "codemode",
  "read",
  "edit",
  "write",
  "grep",
  "find",
  "ls",
];

// The marks these rows wear in the log, whatever this build hands out. `bash`
// stays: the person's shell panel runs lines through the same row. The readers
// and writers stay because an older session still draws one.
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
