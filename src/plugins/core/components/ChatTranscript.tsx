import { type JSX } from "react";
import type { EventPayload } from "@gpuix/native";
import type { PublicInstance, StyleDesc } from "@gpuix/react";
import { ScrollView } from "./ScrollView";
import { PAGE_INSET } from "../lib/ui/transcriptLayout";

export interface ChatTranscriptProps {
  listRef: { current: PublicInstance | null };

  onVisibleRange?: (event: EventPayload) => void;

  transcriptRows: JSX.Element[];
}

const scrollStyle: StyleDesc = {
  flexGrow: 1,
  flexShrink: 1,
  minHeight: 0,
  gap: 0,
  overflow: "hidden",
  marginLeft: -PAGE_INSET,
  marginRight: -PAGE_INSET,
};

export function ChatTranscript(props: ChatTranscriptProps): JSX.Element {
  return (
    <ScrollView
      listRef={props.listRef}
      onVisibleRange={props.onVisibleRange}
      follow="end"
      align="top"
      style={scrollStyle}
    >
      {props.transcriptRows}
    </ScrollView>
  );
}
