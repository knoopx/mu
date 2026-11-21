import { Value } from "typebox/value";
import type { BannerBlockSurface } from "../plugin/manifest";

export const BANNERS_KEY = "banners";

export interface BannerInstance {
  key: string;

  type: string;

  settings: Record<string, unknown>;
}

export interface BannerPlan {
  instances: BannerInstance[];

  problems: string[];
}

interface BannerEntryFields {
  banner?: unknown;
  id?: unknown;
  settings?: unknown;
}

const PROBLEM_LIMIT = 3;

const at = (index: number): string => `${BANNERS_KEY}[${index}]`;

function problemLines(
  path: string,
  settings: unknown,
  block: BannerBlockSurface,
) {
  const lines: string[] = [];
  for (const error of Value.Errors(block.settings ?? {}, settings ?? {})) {
    const where =
      error.instancePath === "" ? path : `${path}${error.instancePath}`;
    lines.push(`${where} ${error.message}`);
    if (lines.length >= PROBLEM_LIMIT) break;
  }
  return lines;
}

function fieldsOf(entry: unknown): BannerEntryFields | null {
  if (typeof entry === "string") return { banner: entry };
  if (entry !== null && typeof entry === "object")
    return entry as BannerEntryFields;
  return null;
}

export function planBanners(
  raw: unknown,
  blocks: readonly BannerBlockSurface[],
): BannerPlan {
  const byId = new Map(blocks.map((block) => [block.id, block]));
  const instances: BannerInstance[] = [];
  const problems: string[] = [];
  const taken = new Set<string>();

  const entries: unknown[] = Array.isArray(raw) ? raw : [];
  if (raw !== undefined && raw !== null && !Array.isArray(raw))
    problems.push(
      `${BANNERS_KEY} is not a list of banner blocks — nothing is shown`,
    );

  entries.forEach((entry, index) => {
    const fields = fieldsOf(entry);
    if (fields === null) {
      problems.push(`${at(index)} is not a banner block name or an object`);
      return;
    }
    const type = typeof fields.banner === "string" ? fields.banner.trim() : "";
    if (type === "") {
      problems.push(`${at(index)} names no banner block`);
      return;
    }
    const block = byId.get(type);
    if (block === undefined) {
      problems.push(
        `${at(index)} names the banner block ${JSON.stringify(type)}, which no loaded plugin declares — is its plugin switched off?`,
      );
      return;
    }

    const given = fields.settings;
    if (block.settings === undefined && given !== undefined) {
      problems.push(
        `${at(index)} sets settings, and the banner block ${JSON.stringify(type)} declares none`,
      );
      return;
    }

    const settings = block.settings
      ? (Value.Default(block.settings, structuredClone(given ?? {})) as Record<
          string,
          unknown
        >)
      : {};
    if (block.settings && !Value.Check(block.settings, settings)) {
      problems.push(...problemLines(at(index), settings, block));
      return;
    }

    const named =
      typeof fields.id === "string" && fields.id.trim() !== ""
        ? fields.id.trim()
        : type;
    const key = taken.has(named) ? `${named}-${instances.length}` : named;
    taken.add(key);
    instances.push({ key, type, settings });
  });

  return { instances, problems };
}
