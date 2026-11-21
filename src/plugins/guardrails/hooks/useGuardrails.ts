import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";

import { warmGuardrails } from "../lib/engine";
import {
  guardrailsEmptyText,
  guardrailPanelRows,
  guardrailStatusText,
  removeGuardrail,
  rulesInDomain,
  toggleGuardrail,
} from "../lib/panelRows";
import type { BandCursor } from "../../core/lib/composer/panelCursor";
import {
  listedRevisions,
  revisionBandCursor,
} from "../../core/lib/composer/revisions";
import type { GuardrailRulePaneProps } from "../components/GuardrailRulePane";
import { PANEL_REVISION_ROWS } from "../constants";
import { rulePaneFactsOf, type PickedRevision } from "../lib/revisions";
import {
  halfHints,
  matchLevelKey,
  type GuardrailsHalf,
  type GuardrailsLevel,
} from "../lib/shortcuts";
import { guardrailsStore } from "../lib/store";
import type { GuardrailsPanelApi, GuardrailsSnapshot } from "../types";
import type { GuardrailRuleRevision, StoredGuardrailRule } from "../types";

function useGuardrailsSnapshot(): GuardrailsSnapshot {
  return useSyncExternalStore(
    guardrailsStore.subscribe,
    guardrailsStore.getSnapshot,
    guardrailsStore.getSnapshot,
  );
}

export interface GuardrailsPanelOptions {
  query: string;

  open: boolean;

  windowWidth: number | undefined;

  clearQuery(): void;
}

const NO_REVISIONS: GuardrailRuleRevision[] = [];

export function useGuardrailsPanel(
  options: GuardrailsPanelOptions,
): GuardrailsPanelApi {
  const { query, open, windowWidth, clearQuery } = options;
  const snapshot = useGuardrailsSnapshot();

  useEffect(() => {
    if (!open) return;
    void warmGuardrails();
  }, [open]);

  const [level, setLevel] = useState<GuardrailsLevel>("domains");
  const [domain, setDomain] = useState("");

  const [half, setHalf] = useState<GuardrailsHalf>("rules");
  const [picked, setPicked] = useState<PickedRevision | null>(null);

  useEffect(() => {
    if (open) return;
    setLevel("domains");
    setDomain("");
    setHalf("rules");
    setPicked(null);
  }, [open]);

  useEffect(() => {
    setHalf("rules");
    setPicked(null);
  }, [level, domain]);

  const out = useCallback((): void => {
    setLevel("domains");
    setDomain("");
    clearQuery();
  }, [clearQuery]);

  useEffect(() => {
    if (level !== "rules") return;
    if (rulesInDomain(snapshot, domain).length > 0) return;
    out();
  }, [level, domain, snapshot, out]);

  const found = useCallback(
    (key: string): StoredGuardrailRule | undefined =>
      rulesInDomain(snapshot, domain).find((rule) => key === `rule:${rule.id}`),
    [snapshot, domain],
  );

  const past = useRef(new Map<string, GuardrailRuleRevision[]>());
  const readFor = useRef<GuardrailsSnapshot | null>(null);

  const revisionsOf = useCallback(
    (ruleId: string): GuardrailRuleRevision[] => {
      if (level !== "rules") return NO_REVISIONS;

      if (readFor.current !== snapshot) {
        readFor.current = snapshot;
        past.current.clear();
      }
      const kept = past.current.get(ruleId);
      if (kept !== undefined) return kept;
      const read = guardrailsStore.revisionsOf(ruleId).revisions;
      past.current.set(ruleId, read);
      return read;
    },
    [level, snapshot],
  );

  const panePropsOf = useCallback(
    (key: string): GuardrailRulePaneProps => {
      const rule = found(key);

      const facts = rulePaneFactsOf({
        rule,
        revisions: rule === undefined ? NO_REVISIONS : revisionsOf(rule.id),
        picked,
        focused: half === "revisions",
        emptyText:
          guardrailPanelRows(snapshot, query, level, domain).length === 0
            ? "no rule matches the words you typed"
            : "move the cursor onto a rule to read its past",
      });
      return {
        ...facts,

        onSelect: (version: number) => {
          if (rule !== undefined) setPicked({ ruleId: rule.id, version });
        },
      };
    },
    [found, half, picked, revisionsOf, level, query, snapshot],
  );

  const cursorOf = useCallback(
    (key: string): BandCursor => {
      const rule = found(key);

      const listed =
        rule === undefined
          ? NO_REVISIONS
          : listedRevisions(revisionsOf(rule.id), PANEL_REVISION_ROWS);
      const mine =
        rule !== undefined && picked !== null && picked.ruleId === rule.id
          ? picked
          : null;

      return revisionBandCursor({
        listed,
        held: half === "revisions",
        picked: mine,
        focus: (target) => setHalf(target === "pane" ? "revisions" : "rules"),
        pick: (version) => {
          if (rule !== undefined) setPicked({ ruleId: rule.id, version });
        },
      });
    },
    [found, half, picked, revisionsOf],
  );

  const rows = useMemo(
    () => guardrailPanelRows(snapshot, query, level, domain),
    [snapshot, query, level, domain],
  );
  const statusText = useMemo(
    () => guardrailStatusText(snapshot, query, rows.length, level, domain),
    [snapshot, query, rows.length, level, domain],
  );
  const emptyText = guardrailsEmptyText(snapshot, level, domain, query);

  const openDomain = useCallback(
    (key: string): boolean => {
      if (level !== "domains" || !key.startsWith("domain:")) return false;
      const name = key.slice("domain:".length);
      if (rulesInDomain(snapshot, name).length === 0) return false;
      setDomain(name);
      setLevel("rules");
      clearQuery();
      return true;
    },
    [level, snapshot, clearQuery],
  );

  const toggle = useCallback((key: string): string => toggleGuardrail(key), []);

  const remove = useCallback(
    (key: string): string => {
      const { message, domainGone } = removeGuardrail(key);
      if (domainGone) out();
      return message;
    },
    [out],
  );

  const runKey = useCallback(
    (id: string): boolean => {
      if (id !== "back") return false;
      if (query.trim() !== "") return false;
      out();
      return true;
    },
    [query, out],
  );

  return {
    snapshot,
    level,
    domain,
    band: windowWidth,
    rows,
    total:
      level === "rules"
        ? rulesInDomain(snapshot, domain).length
        : snapshot.domains.length,
    statusText,
    emptyText,
    keys: halfHints(level, half),
    half,
    cursorOf,
    panePropsOf,
    placeholder:
      level === "rules" ? `Filter ${domain}` : "Filter guardrail domains",
    openDomain,
    back: out,
    toggle,
    remove,
    runKey,
  };
}
