import { definePlugin } from "../core/lib/plugin/manifest";
import { diagnosticsLens } from "./lenses/diagnostics";
import { codeComplexityTool } from "./tools/codeComplexity";
import { codeDeadCodeTool } from "./tools/codeDeadCode";
import { codeDuplicatesTool } from "./tools/codeDuplicates";
import { codeReviewTool } from "./tools/codeReview";
import { codeSymbolInspectTool } from "./tools/codeSymbolInspect";
import { codeSymbolReferencesTool } from "./tools/codeSymbolReferences";
import {
  isCodeQualityTool,
  QualityToolRows,
  qualityChipsOf,
  qualityToolPreviewOf,
} from "./components/QualityToolRows";

export const codeQualityPlugin = definePlugin(
  "code-quality",
  {
    title: "Code quality",
    summary:
      "Grades the project for hard-to-follow code, dead code and clones.",
    icon: "analytics",
    category: "project",
  },
  (app) => {
    app.lenses.register(diagnosticsLens);

    app.tools.register(
      codeComplexityTool,
      codeDeadCodeTool,
      codeDuplicatesTool,
      codeReviewTool,
      codeSymbolInspectTool,
      codeSymbolReferencesTool,
    );

    app.log.rows({
      key: "code-quality",
      owns: isCodeQualityTool,
      body: (item) => <QualityToolRows item={item} />,
      preview: qualityToolPreviewOf,
      chips: qualityChipsOf,
    });
  },
);
