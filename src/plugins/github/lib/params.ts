import { Type } from "typebox";

export const ownerParam = () =>
  Type.String({
    minLength: 1,
    pattern: "^\\s*\\S",
    description:
      "Repository owner — the user or organisation login, as the URL has it.",
  });

export const repoParam = () =>
  Type.String({
    minLength: 1,
    pattern: "^\\s*\\S",
    description: "Repository name, without the owner.",
  });

export const refParam = () =>
  Type.Optional(
    Type.String({
      minLength: 1,
      description:
        "Branch, tag or commit SHA to read from; empty is the repository's default branch.",
    }),
  );

export const pathParam = (one: string) =>
  Type.String({
    minLength: 1,
    description: `The ${one} inside the repository, for example \`docs/README.md\`.`,
  });

export const numberParam = (what: string) =>
  Type.Number({
    minimum: 1,
    description: `The ${what} number, exactly as its URL shows it.`,
  });

export const kindParam = () =>
  Type.Optional(
    Type.Union(
      [
        Type.Literal("repositories"),
        Type.Literal("code"),
        Type.Literal("issues"),
        Type.Literal("commits"),
        Type.Literal("users"),
      ],
      {
        description:
          "What to search (default `repositories`). `code` and `commits` are signed-in reads and answer `unsupported` when the `gh` CLI is not signed in.",
      },
    ),
  );

export const shaParam = () =>
  Type.String({
    minLength: 4,
    pattern: "^\\s*[0-9a-fA-F]",
    description:
      "Commit SHA — full or abbreviated, as any GitHub URL shows it.",
  });

export const loginParam = () =>
  Type.String({
    minLength: 1,
    pattern: "^\\s*\\S",
    description:
      "A GitHub login — a user or an organisation, without the leading `@`.",
  });

export const limitParam = (unit: string, fallback: number, max: number) =>
  Type.Optional(
    Type.Number({
      minimum: 0,
      maximum: max,
      description: `How many ${unit} to return (default ${String(fallback)}, maximum ${String(max)}).`,
    }),
  );

export const flagParam = (description: string) =>
  Type.Optional(Type.Boolean({ description }));

export const refreshParam = () =>
  Type.Optional(
    Type.Boolean({
      description:
        "Read GitHub again, instead of using the answer stored from an earlier call.",
    }),
  );
