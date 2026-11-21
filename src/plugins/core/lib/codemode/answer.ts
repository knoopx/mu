export const MAX_SCRIPT_OUTPUT_LINES = 16;

export interface CodemodeBlock {
  text: string;
  omitted: number;
}

export function codemodeBlockOf(text: string, max: number): CodemodeBlock {
  const lines = text.replace(/\s+$/u, "").split("\n");
  if (lines.length <= max) return { text: lines.join("\n"), omitted: 0 };
  return {
    text: lines.slice(0, max).join("\n"),
    omitted: lines.length - max,
  };
}

const SCRIPT_HEADER =
  /^Script (?:completed|failed)\nWall time ([\d.]+) seconds\nOutput:\n+/;

export interface CodemodeAnswer {
  body: string;

  tookMs: number | null;
}

export function codemodeAnswerOf(output: string): CodemodeAnswer {
  const header = SCRIPT_HEADER.exec(output);
  if (header === null) return { body: output, tookMs: null };

  const seconds = Number.parseFloat(header[1]);
  return {
    body: output.slice(header[0].length),
    tookMs: Number.isFinite(seconds) ? Math.round(seconds * 1000) : null,
  };
}

function codemodeDurationOf(ms: number): string {
  const seconds = ms / 1000;
  if (seconds < 60) return `${seconds.toFixed(1)}s`;

  const whole = Math.floor(seconds);
  const minutes = Math.floor(whole / 60);
  const rest = whole % 60;
  if (minutes < 60) return `${String(minutes)}m ${String(rest)}s`;

  return `${String(Math.floor(minutes / 60))}h ${String(minutes % 60)}m ${String(rest)}s`;
}

export function codemodeCallDurationOf(ms: number): string {
  return ms < 1000 ? `${Math.round(ms)}ms` : codemodeDurationOf(ms);
}

export const codemodeTookOf = (tookMs: number | null): string =>
  tookMs === null ? "" : `Took ${codemodeDurationOf(tookMs)}`;
