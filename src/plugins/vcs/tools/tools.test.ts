// The vcs tools answer questions about a jujutsu repository by running the `jj`
// command line. The test setup stands up an in-memory volume with no repository in
// it, so every tool that is asked anything stops at the first question it asks —
// "is this a repository?" — and answers that it is not, before a single command is
// run. This file stands at that contract: the shape a model sees, the schema each
// command declares, the answer every tool gives outside a repository, and the
// guards the writing tools put in front of a call that would change anything.
import { describe, expect, test } from "vitest";
import {
  VCS_COMMAND_LABELS,
  VCS_CONFLICTS_TOOL,
  VCS_DESCRIBE_TOOL,
  VCS_FILE_DIFF_TOOL,
  VCS_FILE_HISTORY_SHOW_TOOL,
  VCS_FILE_HISTORY_TOOL,
  VCS_FILE_SPLIT_TOOL,
  VCS_HUNK_LIST_TOOL,
  VCS_HUNK_SPLIT_TOOL,
  VCS_LOG_TOOL,
  VCS_NEW_TOOL,
  VCS_OPLOG_TOOL,
  VCS_SQUASH_TOOL,
} from "../constants";
import { jjRoot, NOT_A_REPO } from "../lib/ops";
import { vcsConflictsCommand } from "./vcsConflicts";
import { vcsDescribeCommand } from "./vcsDescribe";
import { vcsFileDiffCommand } from "./vcsFileDiff";
import { vcsFileHistoryCommand } from "./vcsFileHistory";
import { vcsFileHistoryShowCommand } from "./vcsFileHistoryShow";
import { vcsFileSplitCommand } from "./vcsFileSplit";
import { vcsHunkListCommand } from "./vcsHunkList";
import { vcsHunkSplitCommand } from "./vcsHunkSplit";
import { vcsLogCommand } from "./vcsLog";
import { surfaceOf } from "../../core/lib/plugin/surfaces";
import type { CommandSlot } from "../../core/lib/plugin/manifest";
import { vcsNewCommand } from "./vcsNew";
import { vcsOplogCommand } from "./vcsOplog";
import { vcsSquashCommand } from "./vcsSquash";

async function call(
  command: CommandSlot,
  params: Record<string, unknown>,
): Promise<{ text: string; details: Record<string, unknown> }> {
  const result = (await (
    surfaceOf(command) as unknown as {
      execute: (
        toolCallId: string,
        args: Record<string, unknown>,
        signal?: unknown,
      ) => Promise<unknown>;
    }
  ).execute("call", params, undefined)) as unknown as {
    content: { type: string; text?: string }[];
    details: unknown;
  };
  return {
    text: result.content
      .map((part) => (part.type === "text" ? (part.text ?? "") : ""))
      .join("\n"),
    details: result.details as Record<string, unknown>,
  };
}

// One row per command: the name it answers to, the mark the panel draws, whether it
// may run alongside others, the parameters it declares, and which of them a call
// must carry. Read tools run in parallel; tools that write to the repository run one
// at a time.
const COMMANDS: [
  string,
  CommandSlot,
  string,
  "parallel" | "sequential",
  string[],
  string[],
][] = [
  [
    VCS_LOG_TOOL,
    vcsLogCommand,
    "list",
    "parallel",
    ["bookmark", "limit", "oldest_first", "offset", "rev"],
    [],
  ],
  [
    VCS_FILE_DIFF_TOOL,
    vcsFileDiffCommand,
    "difference",
    "parallel",
    ["from", "path", "to"],
    ["from", "path"],
  ],
  [
    VCS_FILE_HISTORY_TOOL,
    vcsFileHistoryCommand,
    "history",
    "parallel",
    ["limit", "offset", "path"],
    ["path"],
  ],
  [
    VCS_FILE_HISTORY_SHOW_TOOL,
    vcsFileHistoryShowCommand,
    "description",
    "parallel",
    ["hash", "path"],
    ["hash", "path"],
  ],
  [VCS_CONFLICTS_TOOL, vcsConflictsCommand, "merge", "parallel", ["rev"], []],
  [
    VCS_OPLOG_TOOL,
    vcsOplogCommand,
    "changeHistory",
    "parallel",
    ["limit", "offset", "oldest_first"],
    [],
  ],
  [
    VCS_DESCRIBE_TOOL,
    vcsDescribeCommand,
    "article",
    "sequential",
    ["hash", "message"],
    ["hash", "message"],
  ],
  [
    VCS_NEW_TOOL,
    vcsNewCommand,
    "add-circle",
    "sequential",
    ["insertAfter", "message", "parent"],
    ["message"],
  ],
  [
    VCS_SQUASH_TOOL,
    vcsSquashCommand,
    "joinFull",
    "sequential",
    ["from", "into", "message"],
    ["from", "into", "message"],
  ],
  [
    VCS_FILE_SPLIT_TOOL,
    vcsFileSplitCommand,
    "verticalSplit",
    "sequential",
    ["files", "insertAfter", "message", "rev"],
    ["files", "message", "rev"],
  ],
  [
    VCS_HUNK_LIST_TOOL,
    vcsHunkListCommand,
    "layers",
    "parallel",
    ["files", "rev"],
    ["rev"],
  ],
  [
    VCS_HUNK_SPLIT_TOOL,
    vcsHunkSplitCommand,
    "callSplit",
    "sequential",
    ["hunks", "insertAfter", "message", "rev"],
    ["hunks", "message", "rev"],
  ],
];

describe("the vcs tools' shape", () => {
  test("each names itself the way the registry and the constants know it", () => {
    for (const [name, command] of COMMANDS) {
      expect(command.name).toBe(name);
    }
  });

  test("each is labelled the way the command table labels it", () => {
    for (const [, command] of COMMANDS) {
      expect(command.label).toBe(VCS_COMMAND_LABELS[command.name]);
    }
  });

  test("each carries the mark the panel draws for it", () => {
    for (const [, command, icon] of COMMANDS) {
      expect(command.icon).toBe(icon);
    }
  });

  test("read tools run alongside others, writing tools one at a time", () => {
    for (const [, command, , mode] of COMMANDS) {
      expect(command.executionMode).toBe(mode);
    }
  });

  test("each carries words that are not empty", () => {
    for (const [, command] of COMMANDS) {
      expect((command.description ?? "").length).toBeGreaterThan(0);
      expect(command.promptSnippet?.length ?? 0).toBeGreaterThan(0);
      expect(Array.isArray(command.promptGuidelines)).toBe(true);
      expect(command.promptGuidelines?.length ?? 0).toBeGreaterThan(0);
    }
  });

  test("each declares the parameters it answers to, and the ones a call must carry", () => {
    for (const [, command, , , properties, required] of COMMANDS) {
      const surface = surfaceOf(command);
      const parameters = (surface.parameters ?? {}) as unknown as {
        properties?: Record<string, unknown>;
        required?: string[];
      };
      expect(Object.keys(parameters.properties ?? {}).sort()).toEqual(
        [...properties].sort(),
      );
      expect([...(parameters.required ?? [])].sort()).toEqual(
        [...required].sort(),
      );
    }
  });
});

describe("outside a repository every vcs tool says so", () => {
  test("the working directory the tests stand up holds no repository", () => {
    expect(jjRoot()).toBe(null);
  });

  // Each row carries just enough to reach the question "is this a repository?":
  // the writing tools check their own inputs first, so those are given valid shapes.
  const REACHES_REPO_QUESTION: [
    string,
    CommandSlot,
    Record<string, unknown>,
  ][] = [
    [VCS_LOG_TOOL, vcsLogCommand, {}],
    [VCS_FILE_DIFF_TOOL, vcsFileDiffCommand, { path: "*", from: "@" }],
    [VCS_FILE_HISTORY_TOOL, vcsFileHistoryCommand, { path: "src/a.ts" }],
    [
      VCS_FILE_HISTORY_SHOW_TOOL,
      vcsFileHistoryShowCommand,
      { path: "src/a.ts", hash: "@" },
    ],
    [VCS_CONFLICTS_TOOL, vcsConflictsCommand, {}],
    [VCS_OPLOG_TOOL, vcsOplogCommand, {}],
    [
      VCS_DESCRIBE_TOOL,
      vcsDescribeCommand,
      { hash: "@", message: "a message" },
    ],
    [VCS_NEW_TOOL, vcsNewCommand, { message: "a message" }],
    [
      VCS_SQUASH_TOOL,
      vcsSquashCommand,
      { from: "@-", into: "@", message: "a message" },
    ],
    [
      VCS_FILE_SPLIT_TOOL,
      vcsFileSplitCommand,
      { rev: "@", files: ["src/a.ts"], message: "a message" },
    ],
    [VCS_HUNK_LIST_TOOL, vcsHunkListCommand, { rev: "@" }],
    [
      VCS_HUNK_SPLIT_TOOL,
      vcsHunkSplitCommand,
      { rev: "@", hunks: ["src/a.c=hunk-1"], message: "a message" },
    ],
  ];

  for (const [name, command, params] of REACHES_REPO_QUESTION) {
    test(`${name} answers that the folder is not a repository`, async () => {
      const answer = await call(command, params);
      expect(answer.details.status).toBe("unsupported");
      // A command in the command api answers with its value, and the surface
      // renders the words inside it; a tool still on the pi surface answers with
      // the words alone. Both carry them.
      expect(answer.text).toContain(NOT_A_REPO);
    });
  }
});

describe("the writing vcs tools guard a call before they touch a repository", () => {
  test("vcs-describe refuses a call with no revision", async () => {
    const answer = await call(vcsDescribeCommand, { hash: "", message: "m" });
    expect(answer.details.status).toBe("failed");
    expect(answer.text).toContain("missing required parameter: hash");
  });

  test("vcs-describe refuses a call with no message", async () => {
    const answer = await call(vcsDescribeCommand, { hash: "@", message: "  " });
    expect(answer.details.status).toBe("failed");
    expect(answer.text).toContain("missing required parameter: message");
  });

  test("vcs-new refuses a call with no message", async () => {
    const answer = await call(vcsNewCommand, { message: "" });
    expect(answer.details.status).toBe("failed");
    expect(answer.text).toContain("missing required parameter: message");
  });

  test("vcs-squash refuses a call with no revision to fold away", async () => {
    const answer = await call(vcsSquashCommand, {
      from: "",
      into: "@",
      message: "m",
    });
    expect(answer.details.status).toBe("failed");
    expect(answer.text).toContain("missing required parameter: from");
  });

  test("vcs-file-split refuses a call with no revision", async () => {
    const answer = await call(vcsFileSplitCommand, {
      rev: "",
      files: ["src/a.ts"],
      message: "m",
    });
    expect(answer.details.status).toBe("failed");
    expect(answer.text).toContain("missing required parameter: rev");
  });

  test("vcs-file-split refuses a call with no files", async () => {
    const answer = await call(vcsFileSplitCommand, {
      rev: "@",
      files: [],
      message: "m",
    });
    expect(answer.details.status).toBe("failed");
    expect(answer.text).toContain("no valid file entries");
  });

  test("vcs-hunk-split refuses a call with no hunks", async () => {
    const answer = await call(vcsHunkSplitCommand, {
      rev: "@",
      hunks: [],
      message: "m",
    });
    expect(answer.details.status).toBe("failed");
    expect(answer.text).toContain("no valid hunk entries");
  });

  test("vcs-hunk-list refuses a call with no revision", async () => {
    const answer = await call(vcsHunkListCommand, { rev: "" });
    expect(answer.details.status).toBe("failed");
    expect(answer.text).toContain("missing required parameter: rev");
  });
});
