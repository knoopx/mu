export const COMMAND_INPUT_KEYS: readonly string[] = ["command", "cmd"];

export const PATH_INPUT_KEYS: readonly string[] = [
  "path",
  "file_path",
  "filePath",
  "file",
  "notebook_path",
];

export const FILE_TEXT_INPUT_KEYS: readonly string[] = [
  "content",
  "newText",
  "oldText",
  "text",
];

function inputTextOf(
  args: Record<string, unknown> | undefined,
  keys: readonly string[],
): string {
  for (const key of keys) {
    const value = args?.[key];
    if (typeof value === "string" && value.trim() !== "") return value;
  }
  return "";
}

export const commandTextOf = (
  args: Record<string, unknown> | undefined,
): string => inputTextOf(args, COMMAND_INPUT_KEYS);

export const pathTextOf = (args: Record<string, unknown> | undefined): string =>
  inputTextOf(args, PATH_INPUT_KEYS);
