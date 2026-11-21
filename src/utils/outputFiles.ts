import { randomBytes } from "node:crypto";
import { writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

/**
 * Files mu writes so the agent can read what an answer left out, such as the
 * whole page behind a capped page read. Every such file is made here, so where
 * they sit can change in one place. Today they sit in the OS temp folder.
 */

/** An answer can carry private text, so only the user may read the file. */
const OUTPUT_FILE_MODE = 0o600;

/**
 * Writes `data` to a new file `<temp>/<prefix>-<random><extension>` and answers
 * with its path. The write refuses an existing path, so a file someone else
 * left there is never followed or overwritten.
 */
export async function writeOutputFile(
  prefix: string,
  extension: string,
  data: string,
): Promise<string> {
  const path = join(
    tmpdir(),
    `${prefix}-${randomBytes(8).toString("hex")}${extension}`,
  );
  await writeFile(path, data, { mode: OUTPUT_FILE_MODE, flag: "wx" });
  return path;
}
