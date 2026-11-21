// One todo line of the file: a bullet, or an annotation such as `FIX:`. `line` is
// its place in the file, which is the id a drop call names back, and `mark` is
// the annotation's word — empty for a plain bullet.
export interface TodoEntry {
  line: number;

  text: string;

  done: boolean;

  mark: string;
}

export interface TodoFile {
  path: string;

  exists: boolean;

  text: string;

  todos: TodoEntry[];

  bytes: number;

  error: string;
}

export type TodoState = "listed" | "added" | "dropped" | "refused";

export interface TodoFigure {
  state: TodoState;

  path: string;

  exists: boolean;

  total: number;

  written: string;

  line: number;

  error: string;
}
