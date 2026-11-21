import { definePlugin } from "../core/lib/plugin/manifest";
import { LensRows, PrintedAnswer } from "./components/LensRows";
import { callPreviewOf, cardPaintsFor } from "./lib/engine";
import { callShapeOf } from "../core/lib/lenses/call";
import { coveredTool } from "./lib/registry";
import { warmGrammar } from "../core/lib/lenses/grammar";
import { checklistLens } from "./lib/lenses/checklist";
import { columnsLens } from "./lib/lenses/columns";
import { jsonLens } from "./lib/lenses/json";
import { unownedTestProviders } from "./lib/run/runs";

export const lensesPlugin = definePlugin(
  "lenses",
  {
    title: "Lenses",
    summary: "Draws what a tool printed as rows you can read.",
    icon: "visibility",
    category: "surface",
  },
  (app) => {
    warmGrammar();

    app.lenses.register(jsonLens, checklistLens, columnsLens);

    app.testing.register(...unownedTestProviders);

    app.log.answer({
      key: "lens",
      draw: (item, printed, printedLines) => (
        <PrintedAnswer
          item={item}
          printed={printed}
          printedLines={printedLines}
        />
      ),
    });

    app.log.rows({
      key: "lens",

      owns: coveredTool,

      claim: "shape",

      frame: "page",

      preview: (item) => callPreviewOf(callShapeOf(item)),

      body: (item) =>
        cardPaintsFor(callShapeOf(item)) ? <LensRows item={item} /> : null,
    });
  },
);
