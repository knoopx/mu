import { readPypiPackage } from "../lib/pypi/detail";
import { fetchToolOf } from "../lib/registry/fetchCommand";

export const pypiFetchCommand = fetchToolOf(
  "pypi",
  {
    tool: "pypi-fetch",
    icon: "download",
    label: "PyPI Package",
    nameHint:
      "The project name, as PyPI spells it — `httpx`, `pydantic-settings`. PyPI folds `-`, `_` and `.` to the same name.",
    versionHint:
      "A release to answer for, when the call is about that one (e.g. `0.27.0`). Empty answers the latest.",
    description:
      "Reads one PyPI project's record: latest release, licence, the Python it needs, " +
      "its requirements with their markers, recent releases and what each ships as " +
      "(wheels, sdists), classifiers, and the opening of its long description. " +
      "Answers for the latest release unless one is named.",
    promptSnippet:
      "Read one PyPI project's record — release, licence, requirements, description",
    promptGuidelines: [
      "Use pypi-fetch before adding a dependency: its record answers the licence, `requires_python` and what the project requires.",
      "A marker on a requirement — `; python_version < '3.9'` — says the requirement only applies there; read it before deciding a dependency is dead weight.",
      "Ask for a version only when the call is about that release; the newest record answers whether to depend on it now.",
    ],
  },
  readPypiPackage,
);
