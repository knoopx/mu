import { XMLParser } from "fast-xml-parser";

const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: "@_",
  parseTagValue: false,
  trimValues: true,

  htmlEntities: true,
  isArray: (_tag, _path, _leaf, isAttribute) => !isAttribute,
});

export type XmlNodes = Record<string, unknown>;

export const parseXml = (source: string): XmlNodes =>
  parser.parse(source) as XmlNodes;

export function elems(node: unknown, tag: string): XmlNodes[] {
  const value = (node as XmlNodes | undefined | null)?.[tag];
  if (value === undefined || value === null) return [];
  if (Array.isArray(value))
    return value.filter((entry) => typeof entry === "object") as XmlNodes[];
  return typeof value === "object" ? [value as XmlNodes] : [];
}

export const first = (node: unknown, tag: string): XmlNodes | undefined =>
  elems(node, tag)[0];

export function text(node: unknown, tag: string): string {
  const value = (node as XmlNodes | undefined | null)?.[tag];
  const leaf = Array.isArray(value) ? value[0] : value;

  if (typeof leaf === "string") return leaf.trim();
  if (typeof leaf === "number" || typeof leaf === "boolean")
    return String(leaf);

  if (typeof leaf === "object" && leaf !== null) {
    const words = (leaf as XmlNodes)["#text"];
    const said = Array.isArray(words) ? words[0] : words;
    if (typeof said === "string") return said.trim();
    if (typeof said === "number" || typeof said === "boolean")
      return String(said);
  }

  return "";
}

export function attrsOf(node: unknown, tag: string): Record<string, string> {
  const value = (node as XmlNodes | undefined | null)?.[tag];
  const leaf = Array.isArray(value) ? value[0] : value;
  if (typeof leaf !== "object" || leaf === null) return {};

  return attrs(leaf as XmlNodes);
}

export function deepCount(node: unknown, tag: string): number {
  if (Array.isArray(node))
    return node.reduce((total, entry) => total + deepCount(entry, tag), 0);
  if (typeof node !== "object" || node === null) return 0;

  let total = 0;
  for (const [key, value] of Object.entries(node)) {
    if (key.startsWith("@_") || key === "#text") continue;
    if (key === tag) total += 1;
    total += deepCount(value, tag);
  }

  return total;
}

export function attrs(node: unknown): Record<string, string> {
  const out: Record<string, string> = {};
  const raw = node as XmlNodes | undefined | null;
  if (raw === undefined || raw === null) return out;

  for (const [key, value] of Object.entries(raw))
    if (key.startsWith("@_")) out[key.slice(2)] = String(value ?? "");

  return out;
}
