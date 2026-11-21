// A cheap text pass before any parse: a file that never spells the word cannot
// hold a site for it, so it never costs a tree.

const WORD_SAFE = /[.*+?^${}()|[\]\\]/gu;

export const mentionPatternOf = (name: string): RegExp =>
  new RegExp(`\\b${name.replace(WORD_SAFE, "\\$&")}\\b`, "gu");

export const mentionCount = (text: string, name: string): number => {
  if (name === "") return 0;
  const pattern = mentionPatternOf(name);
  let count = 0;
  while (pattern.exec(text) !== null) count++;
  return count;
};
