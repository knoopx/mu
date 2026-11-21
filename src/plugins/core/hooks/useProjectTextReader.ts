import { useCallback, useEffect, useMemo, useReducer, useRef } from "react";
import { useProjectSource } from "../components/ProjectSource";
import {
  askProjectText,
  heldProjectText,
  onProjectText,
  projectFileOf,
} from "../lib/files/projectText";

export interface ProjectTextReader {
  /**
   * The text of a project file, read from the cache.
   *
   * A miss is not a refusal: the file is asked for, and the row wearing this
   * reader paints again when the answer lands.
   */
  read(path: string): string | null;
}

/**
 * The reader a log row hands its lens.
 *
 * A lens that needs the lines of a file used to get them by opening the file
 * where it stood: a synchronous read on the thread that draws the window, once
 * for every row that mounted and again whenever the log scrolled the row back
 * into its window. This reader answers from the project text cache instead, and
 * sends any file it was asked for — and did not hold — out through the event
 * loop. Nothing in a paint waits on the disk.
 *
 * The identity of the reader changes when a file arrives for this row, which is
 * what tells the row to read its answer again.
 */
export function useProjectTextReader(): ProjectTextReader {
  const source = useProjectSource();
  const [arrived, tellArrived] = useReducer((held: number) => held + 1, 0);

  // What the render just asked for, gathered while the lens worked, so a row
  // asks the disk only for the files its own answer wanted.
  const touched = useRef<string[]>([]);
  const watched = useRef(new Map<string, () => void>());

  const read = useCallback((path: string): string | null => {
    const file = projectFileOf(path);
    if (file !== "") touched.current.push(file);
    return heldProjectText(file);
  }, []);

  useEffect(() => {
    const files = touched.current;
    touched.current = [];
    if (files.length === 0) return;

    for (const file of new Set(files)) {
      if (!watched.current.has(file))
        watched.current.set(file, onProjectText(file, () => tellArrived()));
      void askProjectText((at) => source.readFile(at), file);
    }
  });

  useEffect(
    () => () => {
      for (const release of watched.current.values()) release();
      watched.current.clear();
    },
    [],
  );

  return useMemo<ProjectTextReader>(() => ({ read }), [read, arrived]);
}
