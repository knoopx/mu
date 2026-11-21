import type { JSX } from "react";
import { useCallback, useMemo, useState } from "react";
import {
  FileTree,
  Icon,
  T,
  useAdwaita,
  type FileTreeNode,
  type IconName,
} from "adwaita-gpuix";
import type { StyleDesc } from "@gpuix/react";

import { FileLink } from "./FileLink";
import { openFileInDefaultApp } from "../lib/files/openFile";
import { mutedText } from "../lib/ui/theme";
import { toolToneColor } from "../lib/ui/toolRowPaint";
import {
  MARKER_GLYPH,
  MARK_LABEL_GAP,
  ROW_DETAIL,
  ROW_LEAD,
  denseRowHeight,
  figureGap,
  monoTextWidth,
} from "../lib/ui/tokens";
import { toolBodyColumn, toolMonoOneLine } from "../lib/ui/toolRows";

export interface FileTreeEntry {
  name: string;

  type: string;

  size: string;

  when: string;

  executable: boolean;

  unreadable: boolean;

  path: string;
}

const isFolder = (type: string): boolean =>
  type === "dir" || type === "folder" || type === "tree";

const MARK_OF_TYPE: Readonly<Record<string, IconName>> = {
  dir: "folder",
  folder: "folder",
  tree: "folder",
  file: "description",
  symlink: "link",
  submodule: "commit",
};

const markOf = (type: string): IconName =>
  MARK_OF_TYPE[type] ?? (isFolder(type) ? "folder" : "description");

const nameInk = (
  t: ReturnType<typeof useAdwaita>,
  entry: FileTreeEntry,
): string =>
  entry.unreadable
    ? toolToneColor(t, "bad")
    : entry.executable
      ? toolToneColor(t, "ok")
      : t.color.text.primary;

const entryRow = (t: ReturnType<typeof useAdwaita>): StyleDesc => ({
  display: "flex",
  flexDirection: "row",
  alignItems: "center",
  gap: MARK_LABEL_GAP,
  height: denseRowHeight(t),
  minWidth: 0,
  flexShrink: 0,
});

const figureColumn = (width: number): StyleDesc => ({
  display: "flex",
  flexDirection: "row",
  alignItems: "baseline",
  justifyContent: "flex-end",
  minWidth: width,
  flexShrink: 0,
});

const figureInk = (t: ReturnType<typeof useAdwaita>): StyleDesc => ({
  fontFamily: t.type.fontFamilyMono,
  whiteSpace: "nowrap",
});

const spellsSubtree = (entries: readonly FileTreeEntry[]): boolean =>
  entries.some((entry) => entry.name.includes("/")) &&
  entries.every((entry) => entry.size === "" && entry.when === "");

interface Branch {
  name: string;

  folder: boolean;

  kids: Map<string, Branch>;
}

const segmentsOf = (name: string): string[] =>
  name
    .replace(/^\.\//, "")
    .split("/")
    .filter((part) => part !== "" && part !== ".");

function forestOf(entries: readonly FileTreeEntry[]): {
  nodes: FileTreeNode[];

  open: string[];

  entryOf: Map<string, FileTreeEntry>;
} {
  const roots = new Map<string, Branch>();
  const entryOf = new Map<string, FileTreeEntry>();

  const kidOf = (level: Map<string, Branch>, name: string): Branch => {
    const found = level.get(name);
    if (found !== undefined) return found;
    const made: Branch = { name, folder: false, kids: new Map() };
    level.set(name, made);
    return made;
  };

  for (const entry of entries) {
    let level = roots;
    let node: Branch | null = null;
    let path = "";
    for (const part of segmentsOf(entry.name)) {
      path = path === "" ? part : `${path}/${String(part)}`;
      node = kidOf(level, part);
      level = node.kids;
    }
    if (node === null) continue;
    node.folder = node.folder || isFolder(entry.type);
    entryOf.set(path, entry);
  }

  const open: string[] = [];
  const nodesOf = (
    level: Map<string, Branch>,
    parent: string,
  ): FileTreeNode[] => {
    const all = [...level.values()];
    const dirs = all.filter((branch) => branch.folder || branch.kids.size > 0);
    const files = all.filter(
      (branch) => !(branch.folder || branch.kids.size > 0),
    );
    const nodes: FileTreeNode[] = [];
    for (const branch of [...dirs, ...files]) {
      const path =
        parent === "" ? branch.name : `${parent}/${String(branch.name)}`;
      if (branch.folder || branch.kids.size > 0) {
        open.push(path);
        nodes.push({
          name: branch.name,
          type: "folder",
          children: nodesOf(branch.kids, path),
        });
      } else {
        nodes.push({ name: branch.name, type: "file" });
      }
    }
    return nodes;
  };

  return { nodes: nodesOf(roots, ""), open, entryOf };
}

function TreeListing({
  entries,
  links,
}: {
  entries: readonly FileTreeEntry[];
  links: boolean;
}): JSX.Element {
  const t = useAdwaita();
  const [refused, setRefused] = useState("");

  // The forest splits every name into segments and rebuilds every branch: a
  // repaint of the panel would otherwise rebuild the whole tree it just drew.
  const forest = useMemo(() => forestOf(entries), [entries]);

  const openFile = useCallback(
    (node: string): void => {
      const path = forest.entryOf.get(node)?.path ?? "";
      if (path === "") return;
      void openFileInDefaultApp(process.cwd(), path).then((result) => {
        if (!result.ok)
          setRefused(`${path}: ${result.error ?? "nothing would open it"}`);
      });
    },
    [forest],
  );

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        minWidth: 0,
        flexShrink: 0,
      }}
    >
      <FileTree
        items={forest.nodes}
        variant="list"
        size={ROW_LEAD}
        defaultExpandedPaths={forest.open}
        {...(links ? { onSelect: openFile } : {})}
      />
      {refused === "" ? null : (
        <T size="micro" color={t.color.functional.destructive}>
          {refused}
        </T>
      )}
    </div>
  );
}

function FlatListing({
  entries,
  links,
}: {
  entries: readonly FileTreeEntry[];
  links: boolean;
}): JSX.Element {
  const t = useAdwaita();

  // The two figure columns each walk every entry to find the widest size and
  // the widest date, and the folders lead the files: all three scans belong to
  // the entries, not to the render that happens to show them.
  const { listed, sizes, dates } = useMemo(() => {
    const flat: readonly FileTreeEntry[] = [
      ...entries.filter((entry) => isFolder(entry.type)),
      ...entries.filter((entry) => !isFolder(entry.type)),
    ];
    const widest = (pick: (entry: FileTreeEntry) => string): number =>
      flat.reduce((wide, entry) => Math.max(wide, pick(entry).length), 0);
    return {
      listed: flat,
      sizes: monoTextWidth(
        t,
        widest((entry) => entry.size),
        t.type[ROW_LEAD],
      ),
      dates: monoTextWidth(
        t,
        widest((entry) => entry.when),
        t.type[ROW_DETAIL],
      ),
    };
  }, [t, entries]);

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        gap: 0,
        minWidth: 0,
        flexShrink: 0,
      }}
    >
      {listed.map((entry, index) => {
        const link = links ? entry.path : "";
        const ink = nameInk(t, entry);
        return (
          <div key={`${entry.name}-${String(index)}`} style={entryRow(t)}>
            <Icon
              name={markOf(entry.type)}
              size={MARKER_GLYPH}
              color={mutedText(t)}
              style={{ flexShrink: 0 }}
            />
            <div style={toolBodyColumn}>
              {link === "" ? (
                <T size={ROW_LEAD} color={ink} style={toolMonoOneLine(t)}>
                  {entry.name}
                </T>
              ) : (
                <FileLink
                  text={entry.name}
                  file={{ path: link }}
                  size={ROW_LEAD}
                  color={ink}
                  style={toolMonoOneLine(t)}
                />
              )}
            </div>
            {dates === 0 && sizes === 0 ? null : (
              <div
                style={{
                  display: "flex",
                  flexDirection: "row",
                  alignItems: "baseline",
                  gap: figureGap(t),
                  flexShrink: 0,
                }}
              >
                {sizes === 0 ? null : (
                  <div style={figureColumn(sizes)}>
                    <T
                      size={ROW_LEAD}
                      color={mutedText(t)}
                      style={figureInk(t)}
                    >
                      {entry.size}
                    </T>
                  </div>
                )}
                {dates === 0 ? null : (
                  <div style={figureColumn(dates)}>
                    <T
                      size={ROW_DETAIL}
                      color={mutedText(t)}
                      style={figureInk(t)}
                    >
                      {entry.when}
                    </T>
                  </div>
                )}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

export function FileTreeRows({
  entries,
  links = true,
}: {
  entries: readonly FileTreeEntry[];

  links?: boolean;
}): JSX.Element | null {
  if (entries.length === 0) return null;

  if (spellsSubtree(entries))
    return <TreeListing entries={entries} links={links} />;

  return <FlatListing entries={entries} links={links} />;
}
