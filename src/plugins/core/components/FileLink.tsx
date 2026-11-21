import { T, useAdwaita, type TextSize } from "adwaita-gpuix";
import { useState, type JSX } from "react";
import type { StyleDesc } from "@gpuix/react";

import { openFileInDefaultApp } from "../lib/files/openFile";
import type { ToolRowFile } from "../lib/ui/toolRowPaint";
import { toolEllipsis, toolGrow } from "../lib/ui/toolRows";

function linkColumn(): StyleDesc {
  return {
    display: "flex",
    flexDirection: "column",
    gap: 0,
    minWidth: 0,
    flexShrink: 1,
  };
}

export interface FileLinkProps {
  text: string;

  file: ToolRowFile;

  size?: TextSize;
  color?: string;
  weight?: string | number;

  style?: StyleDesc;
}

export function FileLink({
  text,
  file,
  size = "caption",
  color,
  weight,
  style = {},
}: FileLinkProps): JSX.Element {
  const t = useAdwaita();
  const [refused, setRefused] = useState("");

  const open = (): void => {
    void openFileInDefaultApp(process.cwd(), file.path).then((result) => {
      if (!result.ok) setRefused(result.error ?? "nothing would open it");
    });
  };

  return (
    <div style={linkColumn()}>
      <div
        aria-label={`Open ${file.path}`}
        onClick={open}
        style={{
          display: "flex",
          flexDirection: "row",
          minWidth: 0,
          flexShrink: 0,
          cursor: "pointer",
          pointerEvents: "auto",
          hover: { textDecoration: "underline" },
        }}
      >
        <T
          size={size}
          color={color ?? t.color.text.primary}
          {...(weight === undefined ? {} : { weight })}
          style={{ ...style, pointerEvents: "none" }}
        >
          {text}
        </T>
      </div>
      {refused === "" ? null : (
        <T
          size="micro"
          color={t.color.functional.destructive}
          style={{ ...toolGrow, ...toolEllipsis }}
        >
          {refused}
        </T>
      )}
    </div>
  );
}
