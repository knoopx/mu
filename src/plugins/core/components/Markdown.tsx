import { memo, useMemo, useState } from "react";
import { T, useAdwaita } from "adwaita-gpuix";
import type { GpuixTheme, StyleDesc } from "@gpuix/react";
import { buildNativeTheme, type ProseScale } from "../lib/ui/theme";
import { openDocumentLink } from "../../../window/openLink";
import type { EventPayload } from "@gpuix/native";
import type { JSX } from "react";

export interface MarkdownProps {
  source?: string;
  paddingX?: number;
  paddingY?: number;

  theme?: GpuixTheme;
  onLinkClick?: (url: string) => void;
  style?: Partial<StyleDesc>;

  scale?: ProseScale;
}

export const Markdown = memo(function Markdown(
  props: MarkdownProps,
): JSX.Element {
  const t = useAdwaita();
  const scale = props.scale ?? "page";
  const source = props.source ?? "";

  // The reason a click failed belongs to the words that carried the link, so it is
  // kept with them and says nothing once another page stands here.
  const [refusal, setRefusal] = useState({ source: "", message: "" });

  const built: GpuixTheme = useMemo(
    () => ({ ...buildNativeTheme(t, "idle", scale), ...props.theme }),
    [t, props.theme, scale],
  );

  const style: StyleDesc = useMemo(
    () => ({
      padding: (props.paddingX ?? 1) * 4,
      paddingTop: (props.paddingY ?? 1) * 4,
      paddingBottom: (props.paddingY ?? 1) * 4,
      ...props.style,
    }),
    [props.paddingX, props.paddingY, props.style],
  );

  // A clicked link opens by itself: the browser for a web address, the program that
  // holds a kind of file for a file of this folder. What cannot be open says so
  // under the words rather than raising at the click.
  const onLinkClick = (e: EventPayload): void => {
    const clicked = e.value ?? "";

    if (props.onLinkClick !== undefined) {
      props.onLinkClick(clicked);
      return;
    }

    void openDocumentLink(clicked).then((result) =>
      setRefusal({
        source,
        message: result.ok ? "" : (result.error ?? "nothing would open it"),
      }),
    );
  };

  const refused = refusal.source === source ? refusal.message : "";

  return (
    <>
      <markdown
        source={source}
        theme={built}
        onLinkClick={onLinkClick}
        style={style}
      />
      {refused === "" ? null : (
        <T
          size="caption"
          color={t.color.functional.destructive}
          style={{
            paddingLeft: style.paddingLeft ?? style.padding ?? 0,
            paddingTop: t.space.xs,
          }}
        >
          {refused}
        </T>
      )}
    </>
  );
});
