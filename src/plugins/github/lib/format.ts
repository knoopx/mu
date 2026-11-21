import { MAX_OUTPUT_LINES } from "../../core/lib/ui/toolOutputMode";

const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const;

const DAY = 86_400_000;

const parse = (value: string): Date | null => {
  const trimmed = value.trim();
  if (trimmed === "") return null;

  const iso = /^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}/u.test(trimmed)
    ? trimmed.replace(" ", "T").replace(/ /g, "")
    : trimmed;
  const date = new Date(
    iso.endsWith("Z") || iso.includes("+") ? iso : `${iso}Z`,
  );
  return Number.isNaN(date.getTime()) ? null : date;
};

export const humanDate = (value: string, now: Date = new Date()): string => {
  const date = parse(value);
  if (date === null) return value;
  const label = `${String(date.getUTCDate())} ${MONTHS[date.getUTCMonth()]}`;
  return date.getUTCFullYear() === now.getUTCFullYear()
    ? label
    : `${label} ${String(date.getUTCFullYear())}`;
};

const humanAge = (value: string, now: Date = new Date()): string => {
  const date = parse(value);
  if (date === null) return value;
  const days = Math.round((now.getTime() - date.getTime()) / DAY);
  if (days < 1) return "today";
  if (days === 1) return "yesterday";
  if (days < 14) return `${String(days)} days ago`;
  if (days < 70) return `${String(Math.round(days / 7))} weeks ago`;
  if (days < 365) return `${String(Math.round(days / 30))} months ago`;
  return `${(days / 365).toFixed(days < 730 ? 1 : 0)} years ago`;
};

export const humanDated = (value: string, now: Date = new Date()): string => {
  const date = parse(value);
  if (date === null) return value;
  const days = Math.round((now.getTime() - date.getTime()) / DAY);
  return days < 8
    ? `${humanDate(value, now)}, ${humanAge(value, now)}`
    : humanDate(value, now);
};

// A row's stars, forks and comments are counted on every repaint of the hit
// list, and a locale's group formatter costs more to build than to use.
const GROUPS = new Intl.NumberFormat("en-US");

export const humanCount = (value: string): string => {
  if (!/^\d+$/u.test(value.trim())) return value;
  const count = Number(value);
  if (count < 10_000) return GROUPS.format(count);
  if (count < 1_000_000)
    return `${(count / 1000).toFixed(count < 100_000 ? 1 : 0)}k`;
  return `${(count / 1_000_000).toFixed(1)}m`;
};

export const humanPerson = (value: string): string => {
  const name = /^(.*)\s*\([^)]*\)$/u.exec(value.trim());
  return (name === null ? value : name[1]).trim();
};

export const humanBranch = (value: string): string =>
  value.includes(":") ? value.slice(value.indexOf(":") + 1) : value;

export const fileBodyLines = (content: string): string[] =>
  content.replace(/\s+$/u, "").split("\n").slice(0, MAX_OUTPUT_LINES);

export const fileLengthWord = (content: string, total: string): string => {
  if (content.trim() === "") return "";
  const lines = content.replace(/\s+$/u, "").split("\n").length;
  const wholeField = /^\d+$/u.test(total.trim()) ? Number(total.trim()) : 0;
  const whole = Math.max(wholeField, lines);
  if (whole === 0) return "";
  const shown = Math.min(lines, MAX_OUTPUT_LINES);
  return shown >= whole
    ? `${String(whole)} lines`
    : `${String(shown)} of ${String(whole)} lines`;
};
