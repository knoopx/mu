import { Type } from "typebox";

export function taskEntrySchema(noun: string, maxChars: number) {
  const item = Type.Object({
    content: Type.String({
      maxLength: maxChars,
      description: `what this ${noun} is — one line naming what it produces, not how it is done`,
    }),
    status: Type.Optional(
      Type.String({
        description: `where the ${noun} stands: \`pending\`, \`in_progress\` or \`completed\`. \`doing\`, \`done\`, \`wip\` and \`In-Progress\` are read as the status they mean; omitted means \`pending\`.`,
      }),
    ),
  });

  return Type.Union(
    [
      item,
      Type.String({
        maxLength: maxChars,
        description: `one ${noun}, not started — the shorthand for a first plan`,
      }),
    ],
    {
      description: `one ${noun} of the plan, or a bare string for a ${noun} not started`,
    },
  );
}
