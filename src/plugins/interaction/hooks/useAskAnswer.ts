import { useEffect, useState } from "react";
import { windowRows } from "../../core/lib/composer/mode";
import {
  createAdvanceResponse,
  createFreeformResponse,
  createSelectionResponse,
} from "../lib/normalize";
import type { AskMode, AskRequest, AskResponse, AskRow } from "../types";

export interface AskAnswerOptions {
  request: AskRequest;

  initialMode?: AskMode;

  onAnswer: (response: AskResponse) => void;

  onCancel: () => void;

  maxVisibleRows: number;
}

export interface AskAnswer {
  mode: AskMode;

  freeformOnly: boolean;
  allowMultiple: boolean;

  rows: AskRow[];

  window: { visible: AskRow[]; start: number; end: number };

  activeIndex: number;
  activeRow: AskRow | undefined;

  activeOptionIndex: number;

  checked: Set<number>;
  checkedCount: number;

  selections: string[];

  titles: string[];

  showList: boolean;

  draft: string;

  setDraft(text: string): void;
  setCursor(at: number): void;
  setMode(mode: AskMode): void;
  move(delta: number): void;
  jumpTo(target: number): void;
  activate(): void;
  acceptAt(at: number): void;
  toggleActive(): boolean;
  advance(): void;
  submitText(): void;
  toggleComment(): void;

  escape(): void;
}

export function useAskAnswer(options: AskAnswerOptions): AskAnswer {
  const { request, initialMode, onAnswer, onCancel, maxVisibleRows } = options;
  const { question } = request;
  const allowMultiple = question.allowMultiple;
  const freeformOnly = question.options.length === 0;

  const [cursor, setCursor] = useState(0);
  const [checked, setChecked] = useState<Set<number>>(() => new Set());
  const [mode, setMode] = useState<AskMode>(
    () => initialMode ?? (freeformOnly ? "freeform" : "select"),
  );
  const [freeformDraft, setFreeformDraft] = useState("");
  const [commentDraft, setCommentDraft] = useState("");
  const [selections, setSelections] = useState<string[]>([]);

  useEffect(() => {
    setCursor(0);
    setChecked(new Set());
    setFreeformDraft("");
    setCommentDraft("");
    setSelections([]);
    setMode(initialMode ?? (freeformOnly ? "freeform" : "select"));
  }, [question.id, initialMode, freeformOnly]);

  const rows: AskRow[] = question.options.map(
    (option, optionIndex): AskRow => ({
      kind: "option",
      option,
      optionIndex,
    }),
  );

  const activeIndex = rows.length === 0 ? 0 : Math.min(cursor, rows.length - 1);
  const activeRow = rows[activeIndex];
  const activeOptionIndex =
    activeRow !== undefined && activeRow.kind === "option"
      ? activeRow.optionIndex
      : -1;

  const move = (delta: number): void => {
    if (rows.length === 0) return;
    const count = rows.length;
    setCursor((prev) => {
      const at = Math.min(prev, count - 1);
      const next = at + delta;
      return next < 0 ? count - 1 : next >= count ? 0 : next;
    });
  };

  const jumpTo = (target: number): void => {
    if (rows.length === 0) return;
    setCursor(Math.max(0, Math.min(target, rows.length - 1)));
  };

  const titlesOf = (indices: Iterable<number>): string[] =>
    Array.from(indices)
      .sort((a, b) => a - b)
      .map((i) => question.options[i]?.label)
      .filter((title): title is string => title !== undefined);

  const submitTitles = (titles: string[]): void => {
    if (titles.length === 0) return;
    const response = createSelectionResponse(titles);
    if (response !== null) onAnswer(response);
  };

  const toggleOption = (optionIndex: number): void => {
    setChecked((prev) => {
      const next = new Set(prev);
      if (next.has(optionIndex)) next.delete(optionIndex);
      else next.add(optionIndex);
      return next;
    });
  };

  const toggleActive = (): boolean => {
    const row = rows[activeIndex];
    if (row === undefined || row.kind !== "option") return false;
    toggleOption(row.optionIndex);
    return true;
  };

  const acceptAt = (at: number): void => {
    const row = rows[at];
    if (row === undefined || row.kind !== "option") return;

    if (allowMultiple) {
      toggleOption(row.optionIndex);
      return;
    }
    submitTitles([row.option.label]);
  };

  const checkedTitles = titlesOf(checked);
  const titles =
    checkedTitles.length > 0
      ? checkedTitles
      : activeOptionIndex >= 0
        ? titlesOf([activeOptionIndex])
        : [];

  const advance = (): void => {
    onAnswer(createAdvanceResponse(checkedTitles));
  };

  const activate = (): void => {
    if (allowMultiple) {
      advance();
      return;
    }
    acceptAt(activeIndex);
  };

  const submitText = (): void => {
    const response =
      mode === "freeform"
        ? createFreeformResponse(freeformDraft)
        : createSelectionResponse(selections, commentDraft);
    if (response !== null) onAnswer(response);
  };

  const toggleComment = (): void => {
    if (mode === "comment") {
      setMode("select");
      return;
    }

    if (titles.length === 0) return;
    setSelections(titles);
    setMode("comment");
  };

  const escape = (): void => onCancel();

  return {
    mode,
    freeformOnly,
    allowMultiple,
    rows,
    window: windowRows(rows, activeIndex, maxVisibleRows),
    activeIndex,
    activeRow,
    activeOptionIndex,
    checked,
    checkedCount: checked.size,
    selections,
    titles,
    showList: mode === "select" && !freeformOnly,
    draft: mode === "freeform" ? freeformDraft : commentDraft,
    setDraft: (text: string): void =>
      mode === "freeform" ? setFreeformDraft(text) : setCommentDraft(text),
    setCursor,
    setMode,
    move,
    jumpTo,
    activate,
    acceptAt,
    toggleActive,
    advance,
    submitText,
    toggleComment,
    escape,
  };
}
