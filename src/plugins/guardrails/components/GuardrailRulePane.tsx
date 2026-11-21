import { T, useAdwaita } from "adwaita-gpuix";
import type { JSX } from "react";
import { RevisionPane } from "../../core/components/composer/revisions";
import { revisionBarOf } from "../../core/lib/composer/revisions";
import { mutedText } from "../../core/lib/ui/theme";
import type { RulePaneResult } from "../lib/revisions";

export interface GuardrailRulePaneProps extends RulePaneResult {
  onSelect(version: number): void;
}

export function GuardrailRulePane(props: GuardrailRulePaneProps): JSX.Element {
  return (
    <RevisionPane
      rows={props.rows}
      at={props.at}
      focused={props.focused}
      emptyText={props.emptyText}
      bar={revisionBarOf({
        chosen: props.chosen,
        total: props.total,
        live: props.live,
        standing: props.standing,
      })}
      onSelect={props.onSelect}
      page={<RulePage {...props} />}
    />
  );
}

function RulePage(props: GuardrailRulePaneProps): JSX.Element {
  const t = useAdwaita();

  if (props.unreadable)
    return (
      <T size="caption" color={mutedText(t)}>
        the sentence this version carried was not kept — its write, its reason
        and its moment are
      </T>
    );

  return (
    <>
      <T size="body">{props.message}</T>
      <T size="caption" color={mutedText(t)}>
        {`${props.domain} · ${props.query}`}
      </T>
    </>
  );
}
