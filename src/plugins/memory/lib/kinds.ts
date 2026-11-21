import type { IconName } from "adwaita-gpuix";

import type { MemoryKind } from "../types";

export interface KindMeta {
  kind: MemoryKind;

  label: string;

  icon: IconName;

  series: number;
}

export const MEMORY_KINDS: readonly MemoryKind[] = [
  "person",
  "company",
  "team",
  "system",
  "integration",
  "meeting",
  "initiative",
  "preference",
  "decision",
  "procedure",
  "skill",
  "fact",
  "episode",
  "reference",
];

const META: Record<MemoryKind, KindMeta> = {
  person: { kind: "person", label: "Person", icon: "person", series: 0 },
  company: { kind: "company", label: "Company", icon: "domain", series: 1 },
  team: { kind: "team", label: "Team", icon: "groups", series: 2 },
  system: { kind: "system", label: "System", icon: "dns", series: 3 },
  integration: {
    kind: "integration",
    label: "Integration",
    icon: "hub",
    series: 4,
  },
  meeting: {
    kind: "meeting",
    label: "Meeting",
    icon: "calendar-month",
    series: 5,
  },
  initiative: {
    kind: "initiative",
    label: "Initiative",
    icon: "flag",
    series: 0,
  },
  preference: {
    kind: "preference",
    label: "Preference",
    icon: "tune",
    series: 1,
  },
  decision: { kind: "decision", label: "Decision", icon: "balance", series: 2 },
  procedure: {
    kind: "procedure",
    label: "Procedure",
    icon: "checklist",
    series: 3,
  },
  skill: {
    kind: "skill",
    label: "Skill",
    icon: "library-books",
    series: 3,
  },
  fact: { kind: "fact", label: "Fact", icon: "lightbulb", series: 4 },
  episode: { kind: "episode", label: "Episode", icon: "history", series: 5 },
  reference: {
    kind: "reference",
    label: "Reference",
    icon: "bookmark",
    series: 0,
  },
};

export const isMemoryKind = (value: unknown): value is MemoryKind =>
  typeof value === "string" &&
  (MEMORY_KINDS as readonly string[]).includes(value);

export function kindOf(
  value: unknown,
  fallback: MemoryKind = "fact",
): MemoryKind {
  if (isMemoryKind(value)) return value;
  const word = typeof value === "string" ? value.trim().toLowerCase() : "";
  const found = MEMORY_KINDS.find((kind) => kind === word);
  return found ?? fallback;
}

export const kindLabel = (kind: MemoryKind): string => META[kind].label;

export const kindIcon = (kind: MemoryKind): IconName => META[kind].icon;

export const titleOf = (name: string): string => {
  const words = name
    .split(/[-_.]+/)
    .filter((word) => word !== "")
    .map((word) =>
      word.length === 0 ? word : `${word[0].toUpperCase()}${word.slice(1)}`,
    );
  return words.join(" ");
};

export const slugOf = (kind: MemoryKind, name: string): string =>
  `${kind}.${name}`;
