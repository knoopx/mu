const DAY_MS = 24 * 60 * 60 * 1000;

export const dateOf = (value: string | number | undefined): string => {
  if (value === undefined || value === "") return "";
  const at =
    typeof value === "number" ? value : Date.parse(String(value).trim());
  if (!Number.isFinite(at)) return "";
  return new Date(at).toISOString().slice(0, 10);
};

const epochOf = (seconds: unknown): Date | null => {
  const value =
    typeof seconds === "number" ? seconds : Number(String(seconds ?? ""));
  if (!Number.isFinite(value) || value <= 0) return null;
  return new Date(value * 1000);
};

export const epochIsoOf = (seconds: unknown): string =>
  epochOf(seconds)?.toISOString() ?? "";

export const epochDateOf = (seconds: unknown): string =>
  epochIsoOf(seconds).slice(0, 10);

export function bytesLabel(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "";
  const units = ["B", "KB", "MB", "GB", "TB"];
  let value = bytes;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  const shown =
    unit === 0 || value >= 100 ? String(Math.round(value)) : value.toFixed(1);
  return `${shown} ${units[unit]}`;
}

export function countLabel(value: number): string {
  if (!Number.isFinite(value) || value < 0) return "";
  if (value >= 1_000_000_000) return `${(value / 1_000_000_000).toFixed(1)}B`;
  if (value >= 1_000_000)
    return `${(value / 1_000_000).toFixed(value >= 10_000_000 ? 0 : 1)}M`;
  if (value >= 1_000) return `${Math.round(value / 1_000)}k`;
  return String(value);
}

export function freshnessLabel(iso: string, now: number = Date.now()): string {
  const at = Date.parse(iso);
  if (!Number.isFinite(at)) return "";

  const minutes = Math.round((now - at) / 60_000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${String(minutes)}m ago`;

  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${String(hours)}h ago`;

  return `${String(Math.round(hours / 24))}d ago`;
}

export function ageLabel(iso: string, now: number = Date.now()): string {
  const at = Date.parse(iso);
  if (!Number.isFinite(at)) return "";
  const days = Math.max(0, Math.round((now - at) / DAY_MS));
  if (days < 31) return `${String(days)}d ago`;
  const months = Math.round(days / 30.4);
  if (months < 24) return `${String(months)}mo ago`;
  return `${(months / 12).toFixed(1)}y ago`;
}
