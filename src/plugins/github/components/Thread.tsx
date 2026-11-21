import type { JSX } from "react";
import { Avatar, Row, T, useAdwaita } from "adwaita-gpuix";
import {
  Message,
  MessageAvatar,
  MessageContent,
  MessageGroup,
} from "adwaita-gpuix/ai";

import { emphasisWeight, figureGap } from "../../core/lib/ui/tokens";
import { mutedText } from "../../core/lib/ui/theme";
import { humanDated } from "../lib/format";
import type { GithubRow } from "../types";

export function Thread({ rows }: { rows: GithubRow[] }): JSX.Element | null {
  const t = useAdwaita();
  const comments = rows.filter((row) => row.name !== "");
  if (comments.length === 0) return null;

  return (
    <MessageGroup style={{ width: "100%", minWidth: 0 }}>
      {comments.map((comment, index) => (
        <Message key={`${comment.name}-${String(index)}`}>
          <MessageAvatar>
            <Avatar name={comment.name} size={32} icon="person" />
          </MessageAvatar>
          <MessageContent>
            <Row gap={figureGap(t)} align="center">
              <T
                size="list"
                weight={emphasisWeight(t)}
                color={t.color.text.primary}
              >
                {comment.name}
              </T>
              {comment.figure === "" ? null : (
                <T size="micro" color={mutedText(t)}>
                  {humanDated(comment.figure)}
                </T>
              )}
            </Row>
            {comment.detail === "" ? null : (
              <T size="body" color={t.color.text.secondary}>
                {comment.detail}
              </T>
            )}
          </MessageContent>
        </Message>
      ))}
    </MessageGroup>
  );
}
