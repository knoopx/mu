const NAME_CHARS = "A-Za-z0-9_$";

export function escapeForWord(name: string): string {
  return name.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&");
}

export function wordPattern(name: string): RegExp {
  return new RegExp(
    `(?<![${NAME_CHARS}])${escapeForWord(name)}(?![${NAME_CHARS}])`,
    "gu",
  );
}

export function mentionCount(text: string, name: string): number {
  if (text === "" || name === "") return 0;
  const pattern = wordPattern(name);
  let count = 0;
  while (pattern.exec(text) !== null) {
    count += 1;
    if (count > 9_999) break;
  }
  return count;
}

export function mentions(text: string, name: string): boolean {
  if (text === "" || name === "") return false;
  return wordPattern(name).test(text);
}
