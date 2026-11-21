import { normalizeQuestions } from "../../lib/normalize";
import type {
  AskQuestion,
  AskRequest,
  AskUserDetails,
  AskUserParams,
} from "../../types";
import type { TranscriptItem } from "../../../core/lib/agent/transcriptState";
import { ran, userTurn } from "../../../../../test/fixtures/turn";
import { toolCallFixture } from "../../../../../test/fixtures/tool";

const RULES_DIR = "~/.config/mu/guardrails";

const RULE_FILES = [
  "package-manager.json      6 rules   bash            armed",
  "nix.json                  4 rules   bash            armed",
  "jj.json                   3 rules   bash            armed",
  "file-safety.json          5 rules   bash, python    armed",
  "legacy-python.json        2 rules   python          armed",
].join("\n");

const MIGRATION_QUESTIONS: AskQuestion[] = [
  {
    id: "legacy",
    question:
      "`legacy-python.json` has not blocked anything in nine weeks. Retire it, or keep it?",
    context: [
      `Rules live in ${RULES_DIR} and belong to you — mu writes none of them.`,
      "`legacy-python.json` holds two rules written before file sources existed, so they read command text only.",
      "`python.json` in the same folder already reads `content` and `newText`, and catches both of the old rules' cases.",
      "Coverage says: package-manager 14 blocks, nix 6, jj 3, file-safety 2, legacy-python 0.",
    ].join("\n"),
    options: [
      {
        label: "Delete the file (Recommended)",
        description:
          "its two cases are already covered by the file-domain rules, and a rule that cannot fire is a rule nobody can prove",
      },
      {
        label: "Rewrite the two rules to read file sources",
        description:
          "same coverage as today, one more file to keep, and nothing new gained",
      },
      {
        label: "Leave it armed",
        description:
          "costs nothing at runtime, but the suite stays unwritten and the coverage line stays at zero",
      },
    ],
    allowMultiple: false,
  },
  {
    id: "fixtures",
    question:
      "If I delete it, do its fixture cases move to `python.fixtures.json` first?",
    context: [
      "Every rule needs one `block-*` case and one `ok-*` case beside it, in `<domain>.fixtures.json`.",
      "The two old rules' cases are: `python -c 'print(1)'` must block, and `uv run script.py` must not.",
      "`python.json` has four cases and neither of those is among them.",
    ].join("\n"),
    options: [
      {
        label: "Move both cases over, then delete",
        description:
          "the false-positive case in particular is the one that keeps the surviving rule honest",
      },
      {
        label: "Drop them with the file",
        description:
          "nothing references them once the rules are gone, and the suite shrinks",
      },
    ],
    allowMultiple: false,
  },
];

export const ASK_FORK_QUESTIONS: AskQuestion[] = normalizeQuestions({
  questions: MIGRATION_QUESTIONS,
} satisfies AskUserParams);

const RELEASE_STEPS: AskQuestion = {
  id: "steps",
  question: "Which of these steps should the release run?",
  context: [
    "The release job takes one answer for all three steps.",
    "Sign stands alone: it needs the signing key on the runner.",
  ].join("\n"),
  options: [
    {
      label: "Sign the archive (Recommended)",
      description:
        "the runner holds the signing key, so the artefact leaves signed",
    },
    {
      label: "Publish the notes",
      description: "the changelog page updates on its own schedule anyway",
    },
    {
      label: "Warm the download cache",
      description: "saves the first visitor a cold fetch, and costs a minute",
    },
  ],
  allowMultiple: true,
};

export const ASK_MULTI_QUESTION: AskQuestion = normalizeQuestions({
  questions: [RELEASE_STEPS],
} satisfies AskUserParams)[0]!;

export const ASK_MULTI_REQUEST: AskRequest = {
  runId: "ask-release-steps",
  question: ASK_MULTI_QUESTION,
  index: 1,
  total: 1,
};

export const ASK_FORK_ARGS = { questions: MIGRATION_QUESTIONS };

export const ASK_FORK_REQUESTS: AskRequest[] = ASK_FORK_QUESTIONS.map(
  (question, i) => ({
    runId: "ask-guardrails-retire",
    question,
    index: i + 1,
    total: ASK_FORK_QUESTIONS.length,
  }),
);

export const ASK_FORK_RUNNING: AskUserDetails = {
  answers: [],
  cancelled: false,
};

export const ASK_FORK_TOOL_ITEM: ReturnType<typeof toolCallFixture> =
  toolCallFixture("call-ask-fork", "ask-user", ASK_FORK_ARGS, "running", "", {
    details: ASK_FORK_RUNNING,
  });

export const ASK_FORK_ITEMS: TranscriptItem[] = [
  userTurn(
    "u-retire-rule",
    "go through my rule files and tell me which of them are earning their keep. if one is dead, say so before you touch it",
    0,
  ),
  ran(
    "c-rules-ls",
    "bash",
    { command: "mu guardrails --coverage --days 63" },
    RULE_FILES,
    4_000,
  ),
  ran(
    "c-read-legacy",
    "read",
    { path: `${RULES_DIR}/legacy-python.json` },
    [
      "{",
      '  "domain": "legacy-python",',
      '  "rules": [',
      "    {",
      '      "id": "python-eval",',
      '      "query": "(command (word) @c (#match? @c \\"^python -c\\"))",',
      '      "correction": "Use `uv run --with <dependency> <script.py>` or the python-eval tool."',
      "    }",
      "  ]",
      "}",
    ].join("\n"),
    8_000,
  ),
  ASK_FORK_TOOL_ITEM,
];
