import { T, useAdwaita } from "adwaita-gpuix";
import type { JSX } from "react";
import { Markdown } from "../../core/components/Markdown";
import {
  RevisionPane,
  RevisionPaneEmpty,
} from "../../core/components/composer/revisions";
import { revisionBarOf } from "../../core/lib/composer/revisions";
import { mutedText } from "../../core/lib/ui/theme";
import type { PagePaneResult } from "../lib/revisions";

export interface SkillPagePaneProps extends PagePaneResult {
  graph: string[];

  onSelect(version: number): void;
}

export function SkillPagePane(props: SkillPagePaneProps): JSX.Element {
  const lists = props.rows.length > 0;
  if (!lists && props.body === "")
    return <RevisionPaneEmpty text={props.emptyText} />;

  return (
    <RevisionPane
      rows={props.rows}
      at={props.at}
      focused={props.focused}
      bar={revisionBarOf({
        chosen: props.chosen,
        total: props.total,
        live: props.live,
        standing: props.standing,
      })}
      lists={lists}
      onSelect={props.onSelect}
      page={<PageBody {...props} />}
    />
  );
}

function PageBody(props: SkillPagePaneProps): JSX.Element {
  const t = useAdwaita();

  if (props.unreadable)
    return (
      <T size="caption" color={mutedText(t)}>
        the text this version carried was not kept — its write, its reason and
        its moment are
      </T>
    );

  return (
    <>
      <T size="caption" color={mutedText(t)}>
        {props.line}
      </T>
      <Markdown source={props.body} scale="band" />
      {props.standing
        ? props.graph.map((line) => (
            <T key={line} size="caption" color={mutedText(t)}>
              {line}
            </T>
          ))
        : null}
    </>
  );
}
