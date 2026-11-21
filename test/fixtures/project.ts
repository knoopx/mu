import type { PromptTemplate } from "@earendil-works/pi-coding-agent";

export const template = (
  name: string,
  description: string,
  argumentHint: string,
  scope: "user" | "project" = "user",
): PromptTemplate => {
  const dir = scope === "project" ? ".pi/prompts" : "~/.pi/agent/prompts";
  return {
    name,
    description,
    argumentHint,
    content: `${description}: $@`,
    sourceInfo: {
      path: `${dir}/${name}.md`,
      source: "auto",
      scope,
      origin: "top-level",
    },
    filePath: `${dir}/${name}.md`,
  };
};

export const PROMPT_TEMPLATES: PromptTemplate[] = [
  template("gate", "Typecheck, then render the stories that changed", ""),
  template("capture", "Render one story and read the shot", "<Title/story>"),
  template(
    "describe",
    "Write the change description for the working copy",
    "",
    "project",
  ),
  template("review", "Review the working copy diff", ""),
  template(
    "shots",
    "Compare a photo's frame with the tile it lands in",
    "<path>",
    "project",
  ),
];
