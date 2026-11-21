import { T, ToggleGroup, useAdwaita, diffRowsOf } from "adwaita-gpuix";
import { useMemo, type JSX } from "react";

import { Markdown } from "../../core/components/Markdown";
import { PatchDiff } from "../../core/components/PatchDiff";
import { RevisionPane } from "../../core/components/composer/revisions";
import { revisionBarOf } from "../../core/lib/composer/revisions";
import { mutedText } from "../../core/lib/ui/theme";
import { CHANGE_ICON, TEXT_ICON } from "../constants";
import { builtinLineOf } from "../lib/builtin";
import { snapshotTextOf, type RecordChange } from "../lib/diff";
import type { RevisionRow } from "../lib/revisions";
import type { MemorySnapshot } from "../types";
import type { RecordView } from "../lib/pane";

export interface MemoryRecordPaneProps {
  name: string;

  rows: readonly RevisionRow[];

  total: number;

  at: number;

  focused: boolean;

  chosen: number;

  live: number;

  view: RecordView;

  snapshot: MemorySnapshot | null;

  change: RecordChange;

  priorMissing: boolean;

  emptyText: string;

  /** Which plugin's code holds the built-in page; "" when the record is stored. */
  builtin: string;

  onSelect(version: number): void;

  onView(view: RecordView): void;
}

const movedOf = (props: MemoryRecordPaneProps): string =>
  props.change.unchanged || props.snapshot === null
    ? ""
    : ` · +${String(props.change.added)} −${String(props.change.removed)}`;

const viewSwitch = (props: MemoryRecordPaneProps): JSX.Element => (
  <ToggleGroup
    size="sm"
    variant="outline"
    value={props.view}
    options={[
      { id: "words", label: "words", icon: TEXT_ICON },
      {
        id: "change",
        label: "change",
        icon: CHANGE_ICON,
        disabled: props.snapshot === null,
      },
    ]}
    onChange={(id) => props.onView(id as RecordView)}
    style={{ flexShrink: 0 }}
  />
);

const pageWords = (props: MemoryRecordPaneProps): string =>
  props.snapshot === null
    ? "the text of this version cannot be read — its action, date and reason are stored, its snapshot is not"
    : "this record says nothing";

export function MemoryRecordPane(props: MemoryRecordPaneProps): JSX.Element {
  // A built-in page has no version list, no bar counting versions and no
  // change to switch to: it has one text, the one the plugin's code keeps.
  const stored = props.builtin === "";

  return (
    <RevisionPane
      rows={props.rows}
      at={props.at}
      focused={props.focused}
      lists={stored}
      emptyText={stored ? props.emptyText : undefined}
      bar={revisionBarOf({
        chosen: props.chosen,
        total: props.total,
        live: props.live,
        standing: props.chosen === props.live,
        suffix: movedOf(props),
      })}
      barEnd={stored ? viewSwitch(props) : undefined}
      onSelect={props.onSelect}
      page={
        props.view === "words" ? (
          <PageOfWords
            snapshot={props.snapshot}
            builtin={props.builtin}
            emptyText={pageWords(props)}
          />
        ) : (
          <PageOfChange
            change={props.change}
            snapshot={props.snapshot}
            priorMissing={props.priorMissing}
          />
        )
      }
    />
  );
}

function PageOfWords({
  snapshot,
  builtin,
  emptyText,
}: {
  snapshot: MemorySnapshot | null;
  builtin: string;
  emptyText: string;
}): JSX.Element {
  const t = useAdwaita();
  if (snapshot === null)
    return (
      <T size="caption" color={mutedText(t)}>
        {emptyText}
      </T>
    );

  return (
    <>
      {builtin === "" ? null : (
        <T size="caption" color={mutedText(t)} style={{ flexShrink: 0 }}>
          {builtinLineOf(builtin)}
        </T>
      )}
      <Markdown
        source={snapshotTextOf(snapshot)}
        scale="band"
        style={{ padding: 0, width: "100%" }}
      />
    </>
  );
}

function PageOfChange({
  change,
  snapshot,
  priorMissing,
}: {
  change: RecordChange;
  snapshot: MemorySnapshot | null;
  priorMissing: boolean;
}): JSX.Element {
  const t = useAdwaita();
  const rows = useMemo(
    () => (change.patch === "" ? [] : diffRowsOf(change.patch)),
    [change.patch],
  );

  if (snapshot === null)
    return (
      <T size="caption" color={mutedText(t)}>
        the text of this version cannot be read, so its change cannot be
        measured
      </T>
    );

  if (change.unchanged)
    return (
      <T size="caption" color={mutedText(t)}>
        this version wrote no words — it is a mark on the record, not a change
        to it
      </T>
    );

  return (
    <div style={{ display: "flex", flexDirection: "column", minWidth: 0 }}>
      {priorMissing ? (
        <T size="caption" color={mutedText(t)}>
          the version before this one is off the list, so every line is counted
          as moved
        </T>
      ) : null}
      <PatchDiff patch={change.patch} rows={rows} />
    </div>
  );
}
