import { describe, expect, test } from "vitest";

import type { ImageBlock } from "../agent/content";
import type { BashRun } from "../agent/agentService";
import type { ChatSession } from "./chatSession";
import {
  navigateTree,
  promptSession,
  runBashLine,
  stoppedNotice,
  stoppedQueue,
  type BashRunSink,
  type PromptDelivery,
  type TreeHandles,
  type TreeTarget,
} from "./sessionCommands";

function jumping(opts: {
  images?: ImageBlock[];
  editorText?: string;
  cancelled?: boolean;
  streaming?: boolean;
}): { session: ChatSession; asked: string[] } {
  const asked: string[] = [];
  const session = {
    streaming: () => opts.streaming === true,
    interrupt: async () => {},
    entryImages: (nodeId: string) => {
      asked.push(nodeId);
      return opts.images ?? [];
    },
    navigateTree: async () => ({
      cancelled: opts.cancelled === true,
      editorText: opts.editorText,
    }),
  } as unknown as ChatSession;
  return { session, asked };
}

interface Landing {
  done: boolean;
  texts: string[];
  pictures: ImageBlock[][];
  notices: string[];
}

const landingOf = (): Landing => ({
  done: false,
  texts: [],
  pictures: [],
  notices: [],
});

const handlesOf = (landing: Landing): TreeHandles => ({
  restore: () => {
    landing.done = true;
  },
  composerText: (text) => {
    landing.texts.push(text);
  },
  composerImages: (images) => {
    landing.pictures.push(images);
  },
  notify: (message) => {
    landing.notices.push(message);
  },
  system: (text) => {
    landing.notices.push(text);
  },
});

const png = (name: string): ImageBlock => ({
  data: Buffer.from(name, "utf8").toString("base64"),
  mimeType: "image/png",
});

const userNode: TreeTarget = { id: "u1" };

describe("promptSession", () => {
  const sending = (opts: {
    streaming?: boolean;
  }): {
    session: ChatSession;
    asked: { text: string; behavior?: PromptDelivery }[];
  } => {
    const asked: { text: string; behavior?: PromptDelivery }[] = [];
    const session = {
      streaming: () => opts.streaming === true,
      send: async (
        text: string,
        _images: unknown,
        behavior?: PromptDelivery,
      ) => {
        asked.push({ text, ...(behavior === undefined ? {} : { behavior }) });
      },
    } as unknown as ChatSession;
    return { session, asked };
  };

  test("a message typed into a running turn steers it", async () => {
    const { session, asked } = sending({ streaming: true });
    promptSession(session, "not that way", undefined, () => {});
    await new Promise((done) => setTimeout(done, 0));

    expect(asked).toEqual([{ text: "not that way", behavior: "steer" }]);
  });

  test("the patient half is taken only when it is asked for", async () => {
    const { session, asked } = sending({ streaming: true });
    promptSession(
      session,
      "summarise when done",
      undefined,
      () => {},
      "followUp",
    );
    await new Promise((done) => setTimeout(done, 0));

    expect(asked[0]?.behavior).toBe("followUp");
  });

  test("an idle session is started, not queued into", async () => {
    const { session, asked } = sending({});
    promptSession(session, "hello", undefined, () => {}, "steer");
    await new Promise((done) => setTimeout(done, 0));

    expect(asked).toEqual([{ text: "hello" }]);
  });

  test("a prompt pi refuses is said in the log", async () => {
    const said: string[] = [];
    const session = {
      streaming: () => false,
      send: async () => {
        throw new Error(
          "Cannot submit a prompt while compaction is in progress",
        );
      },
    } as unknown as ChatSession;
    promptSession(session, "hello", undefined, (text) => said.push(text));
    await new Promise((done) => setTimeout(done, 0));

    expect(said[0]).toContain("compaction is in progress");
  });
});

describe("a stopped run's waiting messages", () => {
  test("the words that never reached the model go back to the composer", () => {
    const stopped = stoppedQueue(
      { steering: ["not that way"], followUp: [] },
      "",
    );

    expect(stopped.count).toBe(1);
    expect(stopped.text).toBe("not that way");
  });

  test("everything the run held comes back, in the order it was sent", () => {
    const stopped = stoppedQueue(
      { steering: ["first"], followUp: ["second", "third"] },
      "",
    );

    expect(stopped.count).toBe(3);
    expect(stopped.text).toBe("first\n\nsecond\n\nthird");
  });

  test("the waiting text stands ahead of a draft, not over it", () => {
    const stopped = stoppedQueue(
      { steering: ["queued"], followUp: [] },
      "typed after",
    );

    expect(stopped.text).toBe("queued\n\ntyped after");
  });

  test("a run holding nothing leaves the draft exactly as it was", () => {
    const stopped = stoppedQueue({ steering: [], followUp: [] }, "a draft");

    expect(stopped.count).toBe(0);
    expect(stopped.text).toBe("a draft");
  });

  test("the notice counts what came back", () => {
    expect(stoppedNotice(1)).toBe(
      "Stopped — the waiting message is back in the composer",
    );
    expect(stoppedNotice(2)).toContain("2 waiting messages");
  });
});

describe("navigateTree", () => {
  test("a jump back hands the message's pictures to the composer with its words", async () => {
    const { session, asked } = jumping({
      images: [png("first"), png("second")],
      editorText: "try it again",
    });
    const landing = landingOf();
    await navigateTree(session, userNode, handlesOf(landing));

    expect(asked).toEqual(["u1"]);
    expect(landing.done).toBe(true);
    expect(landing.texts).toEqual(["try it again"]);
    expect(landing.pictures).toEqual([[png("first"), png("second")]]);

    expect(landing.notices[0]).toContain("2 pictures");
  });

  test("a picture sent with no words still comes back on its own", async () => {
    const { session } = jumping({ images: [png("only")] });
    const landing = landingOf();
    await navigateTree(session, userNode, handlesOf(landing));

    expect(landing.texts).toEqual([]);
    expect(landing.pictures).toEqual([[png("only")]]);
    expect(landing.notices[0]).toBe(
      "Jumped back — the picture is back in the composer",
    );
  });

  test("a message sent with no pictures leaves the draft's own attachments alone", async () => {
    const { session } = jumping({ editorText: "keep going" });
    const landing = landingOf();
    await navigateTree(session, userNode, handlesOf(landing));

    expect(landing.pictures).toEqual([]);
    expect(landing.notices[0]).toBe(
      "Jumped back — the message is back in the composer",
    );
  });

  test("a point with nothing to edit only moves the leaf, and says only that", async () => {
    const { session } = jumping({});
    const landing = landingOf();
    await navigateTree(session, { id: "a1" }, handlesOf(landing));

    expect(landing.texts).toEqual([]);
    expect(landing.pictures).toEqual([]);
    expect(landing.notices).toEqual(["Jumped back to that point"]);
  });

  test("a cancelled navigation leaves the composer untouched", async () => {
    const { session } = jumping({
      images: [png("first")],
      editorText: "try it again",
      cancelled: true,
    });
    const landing = landingOf();
    await navigateTree(session, userNode, handlesOf(landing));

    expect(landing.done).toBe(false);
    expect(landing.texts).toEqual([]);
    expect(landing.pictures).toEqual([]);
    expect(landing.notices).toEqual(["Navigation cancelled"]);
  });

  test("a running turn is cut short before the leaf moves", async () => {
    let interrupted = false;
    const session = {
      streaming: () => true,
      interrupt: async () => {
        interrupted = true;
      },
      entryImages: () => [],
      navigateTree: async () => {
        expect(interrupted).toBe(true);
        return { cancelled: false };
      },
    } as unknown as ChatSession;
    const landing = landingOf();
    await navigateTree(session, userNode, handlesOf(landing));

    expect(landing.done).toBe(true);
  });
});

interface RunLog {
  order: string[];
  pieces: string[];
  answers: BashRun[];
  words: string[];
}

const runLogOf = (): RunLog => ({
  order: [],
  pieces: [],
  answers: [],
  words: [],
});

const sinkOf = (log: RunLog): BashRunSink => ({
  start: (): string => {
    log.order.push("open");
    return "bash-1";
  },
  append: (_id: string, piece: string): void => {
    log.order.push("piece");
    log.pieces.push(piece);
  },
  finish: (_id: string, run: BashRun): void => {
    log.order.push("close");
    log.answers.push(run);
  },
});

function standingLine(opts: {
  chunks?: readonly string[];
  answer?: { output: string; exitCode: number | undefined; stopped?: boolean };
  broke?: string;
}): ChatSession {
  const answer = opts.answer ?? { output: "4 pass", exitCode: 0 };

  return {
    runBash: (command: string, onChunk?: (chunk: string) => void) => {
      for (const chunk of opts.chunks ?? []) onChunk?.(chunk);
      if (opts.broke !== undefined)
        return Promise.reject(new Error(opts.broke));
      return Promise.resolve({
        command,
        output: answer.output,
        exitCode: answer.exitCode,
        ...(answer.stopped === true ? { stopped: true } : {}),
      });
    },
    stopBash: () => {},
  } as unknown as ChatSession;
}

describe("a command line run into the log", () => {
  test("the row opens before the command wrote anything, and closes with its answer", async () => {
    const log = runLogOf();
    await runBashLine(
      standingLine({ chunks: ["12 pass", ", 0 fail"] }),
      sinkOf(log),
      "bun test",
      (text) => log.words.push(text),
    );

    expect(log.order).toEqual(["open", "piece", "piece", "close"]);
    expect(log.pieces).toEqual(["12 pass", ", 0 fail"]);
    expect(log.answers[0]!.output).toBe("4 pass");
    expect(log.answers[0]!.exitCode).toBe(0);
    expect(log.words).toEqual([]);
  });

  test("a piece cut through a terminal sequence still reaches the row as words", async () => {
    const log = runLogOf();
    await runBashLine(
      standingLine({ chunks: ["built \x1b[3", "1m2s\x1b[0m\r\n"] }),
      sinkOf(log),
      "bun run build",
      (text) => log.words.push(text),
    );

    expect(log.pieces.join("")).toBe("built 2s\n");
    expect(log.pieces.some((piece) => piece.includes("\x1b"))).toBe(false);
  });

  test("a line stopped on the way closes its row with what it wrote", async () => {
    const log = runLogOf();
    await runBashLine(
      standingLine({
        chunks: ["watching for changes"],
        answer: {
          output: "watching for changes",
          exitCode: undefined,
          stopped: true,
        },
      }),
      sinkOf(log),
      "bun run dev",
      (text) => log.words.push(text),
    );

    const answer = log.answers[0]!;
    expect(log.order).toEqual(["open", "piece", "close"]);
    expect(answer.stopped).toBe(true);
    expect(answer.exitCode).toBeUndefined();
    expect(log.words).toEqual([]);
  });

  test("a line that broke still closes its row, and says what happened", async () => {
    const log = runLogOf();
    await runBashLine(
      standingLine({ chunks: ["starting"], broke: "spawn bash ENOENT" }),
      sinkOf(log),
      "bun test",
      (text) => log.words.push(text),
    );

    expect(log.order).toEqual(["open", "piece", "close"]);
    expect(log.answers[0]!.stopped).toBe(true);
    expect(log.answers[0]!.output).toBe("");
    expect(log.words).toEqual(["Command failed: spawn bash ENOENT"]);
  });

  test("two lines running at once keep their rows apart", async () => {
    const log = runLogOf();
    let second = 0;
    const sink: BashRunSink = {
      start: (): string => {
        second += 1;
        log.order.push(`open ${String(second)}`);
        return `bash-${String(second)}`;
      },
      append: (id: string, piece: string): void => {
        log.pieces.push(`${id}:${piece}`);
      },
      finish: (id: string): void => {
        log.order.push(`close ${id}`);
      },
    };

    await Promise.all([
      runBashLine(
        standingLine({ chunks: ["one"] }),
        sink,
        "echo one",
        () => {},
      ),
      runBashLine(
        standingLine({ chunks: ["two"] }),
        sink,
        "echo two",
        () => {},
      ),
    ]);

    expect(log.pieces).toEqual(["bash-1:one", "bash-2:two"]);
    expect(log.order).toEqual([
      "open 1",
      "open 2",
      "close bash-1",
      "close bash-2",
    ]);
  });
});
