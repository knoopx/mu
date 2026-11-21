// A plugin that lives in a folder rather than in this tree. It is handed the
// same api a plugin written inside mu is handed, and it imports nothing from
// here: the api object is the whole door. The tool's parameters are plain JSON
// Schema, so the folder needs no package of its own.
import { readFileSync } from "node:fs";

const WORD = /[A-Za-z0-9_'’-]+/g;

export default {
  name: "wordcount",

  setup(app) {
    app.commands.register({
      name: "word-count",

      icon: "text",

      label: "Count the words of a file",

      description:
        "Counts the words of one file and reports the count beside the number of " +
        "lines it has. The file is read whole, so a huge file costs a read.",

      promptSnippet: "Count the words of one file",

      parameters: {
        type: "object",

        properties: {
          path: {
            type: "string",

            minLength: 1,

            description: "The file to read, as the shell would name it.",
          },
        },

        required: ["path"],

        additionalProperties: false,
      },

      async execute(_toolCallId, params) {
        const text = readFileSync(String(params.path ?? ""), "utf8");

        const words = (text.match(WORD) ?? []).length;
        const lines = text.split("\n").length;

        return {
          content: [
            {
              type: "text",

              text: `${String(params.path)}: ${String(words)} words across ${String(lines)} lines`,
            },
          ],

          details: { words, lines },
        };
      },
    });

    // The row this tool's call wears. `owns` names the tool, and `preview` is
    // the one line the closed row shows — here, the figures the tool returned.
    app.log.rows({
      key: "wordcount",

      owns: (tool) => tool === "word-count",

      preview: (item) => {
        const figure = item.details as
          | { words?: number; lines?: number }
          | undefined;
        if (typeof figure?.words !== "number") return null;
        return `${String(figure.words)} words across ${String(figure.lines ?? 0)} lines`;
      },
    });
  },
};
