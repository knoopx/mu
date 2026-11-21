import { host } from "../../registry";
import type { CallRule, Lens } from "../../core/lib/lenses/types";
import type {
  RegisteredLens,
  RegisteredRule,
} from "../../core/lib/plugin/host";

const byRank = <T extends { rank: number }>(list: readonly T[]): T[] =>
  [...list].sort((a, b) => a.rank - b.rank);

const namesACommand = (rule: CallRule): boolean =>
  !rule.tools.includes("*") || rule.tools.length > 1;

const namedFirst = (a: RegisteredRule, b: RegisteredRule): number =>
  Number(namesACommand(b.rule)) - Number(namesACommand(a.rule)) || a.rank - b.rank;

interface Tables {
  lenses: readonly Lens[];
  rules: readonly CallRule[];
}

const cached = new Map<string, Tables>();

function tables(): Tables {
  const { lenses, rules } = host().slots;
  const key = `${String(lenses.length)}:${String(rules.length)}`;
  const found = cached.get(key);
  if (found !== undefined) return found;

  const built: Tables = {
    lenses: byRank(lenses as readonly RegisteredLens[]).map((e) => e.lens),
    rules: [...rules].sort(namedFirst).map((e) => e.rule),
  };
  cached.set(key, built);
  return built;
}

export const lensTable = (): readonly Lens[] => tables().lenses;

export const ruleTable = (): readonly CallRule[] => tables().rules;

export const ruleCovers = (rule: CallRule, tool: string): boolean =>
  rule.tools.includes("*") || rule.tools.includes(tool.toLowerCase());

export function coveredCommand(name: string): boolean {
  const tool = name.toLowerCase();
  return ruleTable().some((rule) => ruleCovers(rule, tool));
}
