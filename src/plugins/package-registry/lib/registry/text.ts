import { countLabel } from "../../../core/lib/utils/measures";

export const downloadsLabel = (downloads: number): string => {
  const shown = countLabel(downloads);
  return shown === "" ? "" : `${shown}/wk`;
};

export function readmeOpening(
  readme: string,
  maxChars: number,
): {
  text: string;
  truncated: boolean;
} {
  const lines = readme
    .replace(/\r\n/g, "\n")
    .split("\n")
    .map((line) => line.trimEnd());
  const kept: string[] = [];
  let blank = 0;
  let chars = 0;

  for (const line of lines) {
    if (line === "") {
      blank += 1;
      if (blank > 1) continue;
    } else blank = 0;
    chars += line.length + 1;
    if (chars > maxChars)
      return { text: kept.join("\n").trim(), truncated: true };
    kept.push(line);
  }
  return { text: kept.join("\n").trim(), truncated: false };
}
