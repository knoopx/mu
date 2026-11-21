import type { PromptTemplate } from "@earendil-works/pi-coding-agent";

export interface PromptPill {
  name: string;

  description: string;

  /** The words the agent is sent when the pill is clicked: the file's body. */
  body: string;
}

const CUT = /(?:\.{3}|…)$/;

const DANGLING = /[,;:.\-(\s]+$/;

const HANGING = /\s+(?:a|an|and|at|by|for|in|is|its|of|on|or|the|to|with)$/i;

function descriptionOf(template: PromptTemplate): string {
  let text = (template.description ?? "")
    .replace(/^#{1,6}\s+/, "")
    .replace(/`/g, "")
    .replace(/\*\*|__/g, "")
    .replace(/\s+/g, " ")
    .trim();
  if (!CUT.test(text)) return text;

  let kept = text.replace(CUT, "").trimEnd();
  const lastSpace = kept.lastIndexOf(" ");
  if (lastSpace > 24) kept = kept.slice(0, lastSpace);
  while (HANGING.test(kept)) kept = kept.replace(HANGING, "");
  kept = kept.replace(DANGLING, "");
  return kept.length === 0 ? "" : `${kept}…`;
}

const scopeRank = (template: PromptTemplate): number =>
  template.sourceInfo.scope === "project" ? 0 : 1;

export function pillsFromTemplates(
  templates: readonly PromptTemplate[],
): PromptPill[] {
  const seen = new Set<string>();
  const pills: { rank: number; pill: PromptPill }[] = [];
  for (const template of templates) {
    const name = template.name.trim();
    if (name.length === 0 || seen.has(name)) continue;
    seen.add(name);
    pills.push({
      rank: scopeRank(template),
      pill: {
        name,
        description: descriptionOf(template),
        body: template.content.trim(),
      },
    });
  }
  pills.sort(
    (a, b) => a.rank - b.rank || a.pill.name.localeCompare(b.pill.name),
  );
  return pills.map((entry) => entry.pill);
}
