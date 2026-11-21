import { readNpmPackage } from "../lib/npm/detail";
import { fetchToolOf } from "../lib/registry/fetchCommand";

export const npmFetchCommand = fetchToolOf(
  "npm",
  {
    tool: "npm-fetch",
    icon: "download",
    label: "npm Package",
    nameHint:
      "The package name, exactly as npm spells it — `zod`, or `@scope/name`. No spaces, no path.",
    versionHint:
      "A version to answer for, when the call is about that one (e.g. `3.23.8`). Empty answers the latest.",
    description:
      "Reads one npm package's registry record: latest version, licence, what it runs " +
      "on, its runtime dependencies with their ranges, recent releases and what each " +
      "ships as, weekly downloads, and the opening of its README. Answers for the " +
      "latest version unless one is named.",
    promptSnippet:
      "Read one npm package's record — version, licence, dependencies, README",
    promptGuidelines: [
      "Use npm-fetch before adding a dependency: its record answers the licence, the runtime requirement and how many packages it pulls in.",
      "Ask for a version only when the call is about that version; the newest record is the answer to whether to depend on something now.",
      "The README in the answer is an opening, not the file: follow `homepage` or the repository when the docs are the question.",
    ],
  },
  readNpmPackage,
);
