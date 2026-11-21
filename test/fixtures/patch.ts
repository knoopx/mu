export const patchRows = (rows: number, path?: string): string[] => {
  const lines =
    path === undefined
      ? ["@@ -1,59 +1,59 @@"]
      : [`diff --git a/${path} b/${path}`, "@@ -1,59 +1,59 @@"];
  while (lines.length < rows) {
    const at = String(lines.length);
    lines.push(`-row ${at}`);
    if (lines.length < rows) lines.push(`+row ${at} fixed`);
  }
  return lines;
};
