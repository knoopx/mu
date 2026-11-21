import { definePlugin } from "../core/lib/plugin/manifest";
import { CODE_QUALITY_IDENTITY } from "./identity";
import { diagnosticsLens } from "./lenses/diagnostics";
import { codeComplexityCommand } from "./tools/codeComplexity";
import { codeDeadCodeCommand } from "./tools/codeDeadCode";
import { codeDuplicatesCommand } from "./tools/codeDuplicates";
import { codeReviewCommand } from "./tools/codeReview";
import { codeSymbolInspectCommand } from "./tools/codeSymbolInspect";
import { codeSymbolReferencesCommand } from "./tools/codeSymbolReferences";
import {
  isCodeQualityCommand,
  QualityToolRows,
  qualityChipsOf,
  qualityToolPreviewOf,
} from "./components/QualityToolRows";

export const codeQualityPlugin = definePlugin(
  "code-quality",
  CODE_QUALITY_IDENTITY,
  (app) => {
    app.lenses.register(diagnosticsLens);

    app.commands.register(
      codeComplexityCommand,
      codeDeadCodeCommand,
      codeDuplicatesCommand,
      codeReviewCommand,
      codeSymbolInspectCommand,
      codeSymbolReferencesCommand,
    );

    app.log.rows({
      key: "code-quality",
      owns: isCodeQualityCommand,
      body: (item) => <QualityToolRows item={item} />,
      preview: qualityToolPreviewOf,
      chips: qualityChipsOf,
    });
  },
);
