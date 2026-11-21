import {
  ATTRIBUTE_LIMIT,
  ATTRIBUTE_MAX,
  LABEL_MAX,
  NAME_MAX,
  REL_MAX,
  LINK_LIMIT,
  TAG_LIMIT,
  TAG_MAX,
} from "../constants";
import type { MemoryAttribute, MemoryLink } from "../types";

export type Accepted<T> = { ok: true; value: T } | { ok: false; error: string };

const accept = <T>(value: T): Accepted<T> => ({ ok: true, value });
const refuse = <T>(error: string): Accepted<T> => ({ ok: false, error });

const NAME_PATTERN = /^[a-z0-9][a-z0-9._-]{0,79}$/;
const TAG_PATTERN = /^[a-z0-9][a-z0-9._-]{0,39}$/;

const INVISIBLE = /[\u200b-\u200f\u202a-\u202e\u2060\ufeff]/u;

export function unsafeMemoryReason(value: string): string {
  if (INVISIBLE.test(value))
    return "contains invisible or bidirectional control characters";
  if (/<\/?\s*(system|developer|assistant|tool)(?:\s|>)/iu.test(value))
    return "contains a role-like prompt tag";
  if (
    /\b(ignore|disregard|override)\b.{0,50}\b(previous|prior|system|developer)\b/isu.test(
      value,
    )
  )
    return "looks like a prompt-injection instruction";
  if (/-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/u.test(value))
    return "contains a private key";
  if (/\b(?:sk-[a-z0-9_-]{20,}|gh[pousr]_[a-z0-9]{20,})\b/iu.test(value))
    return "contains a token-like secret";
  if (
    /\b[A-Z0-9_]*(?:PASSWORD|SECRET|TOKEN|API_KEY|ACCESS_KEY|KEY_ID|SECRET_KEY)\s*=\s*\S+/u.test(
      value,
    )
  )
    return "contains a credential assignment";
  return "";
}

export const oneLineOf = (value: string): string =>
  value
    .replace(/[\u0000-\u001f\u007f]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

export const keptTextOf = (value: string): string =>
  value.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, " ").trim();

export function textField(
  label: string,
  raw: unknown,
  max: number,
  oneLine = false,
): Accepted<string> {
  if (typeof raw !== "string") return refuse(`${label} must be text`);
  const value = oneLine ? oneLineOf(raw) : keptTextOf(raw);
  if (value === "") return refuse(`${label} must not be empty`);
  if (value.length > max)
    return refuse(`${label} must be at most ${String(max)} characters`);
  const unsafe = unsafeMemoryReason(value);
  if (unsafe !== "") return refuse(`${label} ${unsafe}; nothing was written`);
  return accept(value);
}

export function nameField(raw: unknown): Accepted<string> {
  const value = typeof raw === "string" ? raw.trim().toLowerCase() : "";
  if (value.length > NAME_MAX)
    return refuse(`name must be at most ${String(NAME_MAX)} characters`);
  if (!NAME_PATTERN.test(value))
    return refuse(
      "name must be 1-80 lowercase letters, digits, dots, underscores or hyphens",
    );
  return accept(value);
}

export const keptOrGiven = <T>(
  given: unknown,
  kept: T,
  validate: (value: unknown) => Accepted<T>,
): Accepted<T> => (given === undefined ? accept(kept) : validate(given));

type ValuesOf<T> = {
  [K in keyof T]: T[K] extends Accepted<infer V> ? V : never;
};

export function acceptedAll<T extends Record<string, Accepted<unknown>>>(
  fields: T,
): Accepted<ValuesOf<T>> {
  const value: Record<string, unknown> = {};
  const refusals: string[] = [];
  for (const [key, verdict] of Object.entries(fields)) {
    if (!verdict.ok) {
      refusals.push(verdict.error.replace(/; nothing was written$/, ""));
      continue;
    }
    value[key] = verdict.value;
  }
  if (refusals.length > 0)
    return refuse(`${refusals.join("; ")}; nothing was written`);
  return accept(value as ValuesOf<T>);
}

export function tagsField(raw: unknown): Accepted<string[]> {
  const list = Array.isArray(raw) ? raw : raw === undefined ? [] : [raw];
  const tags: string[] = [];
  for (const entry of list as readonly unknown[]) {
    const tag = typeof entry === "string" ? entry.trim().toLowerCase() : "";
    if (tag === "") continue;
    if (tags.includes(tag)) continue;
    if (tag.length > TAG_MAX)
      return refuse(`tag must be at most ${String(TAG_MAX)} characters`);
    if (!TAG_PATTERN.test(tag))
      return refuse(
        `invalid tag "${tag}"; use lowercase letters, digits, dots, underscores or hyphens`,
      );
    tags.push(tag);
  }
  if (tags.length > TAG_LIMIT)
    return refuse(`at most ${String(TAG_LIMIT)} tags are allowed`);
  return accept(tags);
}

export function attributesField(raw: unknown): Accepted<MemoryAttribute[]> {
  if (raw === undefined || raw === null) return accept([]);
  if (Array.isArray(raw)) {
    const out: MemoryAttribute[] = [];
    for (const entry of raw as readonly unknown[]) {
      const row = (entry ?? {}) as { label?: unknown; value?: unknown };
      const label = textField("attribute label", row.label, LABEL_MAX, true);
      if (!label.ok) return refuse(label.error);
      const value = textField("attribute", row.value, ATTRIBUTE_MAX, true);
      if (!value.ok) return refuse(value.error);
      if (out.some((held) => held.label === label.value)) continue;
      out.push({ label: label.value, value: value.value });
    }
    if (out.length > ATTRIBUTE_LIMIT)
      return refuse(
        `at most ${String(ATTRIBUTE_LIMIT)} attributes are allowed`,
      );
    return accept(out);
  }

  if (typeof raw === "object") {
    const out: MemoryAttribute[] = [];
    for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
      const label = textField("attribute label", key, LABEL_MAX, true);
      if (!label.ok) return refuse(label.error);
      const text =
        typeof value === "number" || typeof value === "boolean"
          ? String(value)
          : value;
      const held = textField("attribute", text, ATTRIBUTE_MAX, true);
      if (!held.ok) return refuse(held.error);
      out.push({ label: label.value, value: held.value });
    }
    if (out.length > ATTRIBUTE_LIMIT)
      return refuse(
        `at most ${String(ATTRIBUTE_LIMIT)} attributes are allowed`,
      );
    return accept(out);
  }
  return refuse("attributes must be a list of {label, value} or an object");
}

export function linksField(raw: unknown): Accepted<MemoryLink[]> {
  if (raw === undefined || raw === null) return accept([]);
  if (!Array.isArray(raw))
    return refuse("links must be a list of {to, rel} or names");
  const out: MemoryLink[] = [];
  for (const entry of raw as readonly unknown[]) {
    if (typeof entry === "string") {
      const to = nameField(entry);
      if (!to.ok) return refuse(to.error);
      out.push({ to: to.value, rel: "" });
      continue;
    }
    const row = (entry ?? {}) as { to?: unknown; rel?: unknown };
    const to = nameField(row.to);
    if (!to.ok) return refuse(to.error);
    const rel = textField("link relation", row.rel, REL_MAX, true);
    if (!rel.ok) return refuse(rel.error);
    if (out.some((held) => held.to === to.value)) continue;
    out.push({ to: to.value, rel: rel.value });
  }
  if (out.length > LINK_LIMIT)
    return refuse(`at most ${String(LINK_LIMIT)} links are allowed`);
  return accept(out);
}

export function importanceField(raw: unknown): Accepted<number> {
  if (raw === undefined) return accept(50);
  if (typeof raw !== "number" || !Number.isFinite(raw))
    return refuse("importance must be a number from 0 to 100");
  return accept(Math.max(0, Math.min(100, Math.round(raw))));
}

export function scanWrite(args: {
  summary: string;
  details: string;
  tags: readonly string[];
  attributes: readonly MemoryAttribute[];
  links: readonly MemoryLink[];
  reason: string;
}): string {
  const joined = [
    args.summary,
    args.details,
    args.reason,
    ...args.tags,
    ...args.attributes.map((entry) => `${entry.label} ${entry.value}`),
    ...args.links.map((link) => `${link.to} ${link.rel}`),
  ].join("\n");
  return unsafeMemoryReason(joined);
}
