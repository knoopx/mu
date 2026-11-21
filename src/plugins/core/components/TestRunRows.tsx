import { Icon, StatusGlyph, T, useAdwaita } from "adwaita-gpuix";
import type { JSX } from "react";

import { PrintedOutput } from "./ToolPrintedOutput";
import { STATE_GLYPH } from "../lib/ui/tokens";
import { toolEllipsis, toolLineFlush, toolText } from "../lib/ui/toolRows";
import { toolBodyStack } from "../lib/ui/toolRowPaint";
import type { TestFile, TestCase } from "../lib/testing/types";

function TestRow({
  test,
  indent,
}: {
  test: TestCase;
  indent: number;
}): JSX.Element {
  const t = useAdwaita();
  const broke = test.status === "failed";
  const error = test.error.trim();

  return (
    <div style={toolBodyStack(t)}>
      <div style={toolLineFlush(t)}>
        <StatusGlyph
          status={broke ? "error" : "complete"}
          size={STATE_GLYPH}
          style={{ flexShrink: 0 }}
        />
        <T
          size="caption"
          color={t.color.text.primary}
          style={{ ...toolText(t), ...toolEllipsis }}
        >
          {test.name}
        </T>
      </div>
      {broke && error !== "" ? (
        <div style={{ paddingLeft: indent, minWidth: 0 }}>
          <PrintedOutput text={error} mode="code" failure />
        </div>
      ) : null}
    </div>
  );
}

function SuiteHead({ suite }: { suite: TestFile }): JSX.Element {
  const t = useAdwaita();

  return (
    <div style={toolLineFlush(t)}>
      <Icon
        name="article"
        size={STATE_GLYPH}
        color={t.color.text.primary}
        style={{ flexShrink: 0 }}
      />
      <T
        size="caption"
        color={t.color.text.primary}
        style={{ ...toolText(t), ...toolEllipsis }}
      >
        {suite.name}
      </T>
    </div>
  );
}

export function TestRunRows({
  suites,
}: {
  suites: readonly TestFile[];
}): JSX.Element {
  const t = useAdwaita();

  const step = STATE_GLYPH + t.space.sm;

  return (
    <>
      {suites.map((suite, at) => (
        <div key={`${suite.name}-${String(at)}`} style={toolBodyStack(t)}>
          {suite.name === "" ? null : <SuiteHead suite={suite} />}
          <div
            style={{
              ...toolBodyStack(t),
              ...(suite.name === "" ? {} : { paddingLeft: step }),
            }}
          >
            {suite.tests.map((test, index) => (
              <TestRow
                key={`${test.name}-${String(index)}`}
                test={test}
                indent={step}
              />
            ))}
          </div>
        </div>
      ))}
    </>
  );
}
