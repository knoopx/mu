import { describe, expect, test } from "bun:test";
import type { JSX } from "react";
import { createTestRoot } from "@gpuix/react/testing";

import {
  useChatSessionCommands,
  type ChatSessionCommands,
} from "./useChatSessionCommands";
import type { ChatSession } from "../lib/session/chatSession";
import type { BashRun } from "../lib/agent/agentService";
import { stubChatSession } from "../../../../test/chatSource";

interface Seen {
  order: string[];
  pieces: string[];
  answers: BashRun[];
  words: string[];
}

const seenOf = (): Seen => ({ order: [], pieces: [], answers: [], words: [] });

function CommandProbe(props: {
  session(): ChatSession | null;
  seen: Seen;
  onReady(api: ChatSessionCommands): void;
}): JSX.Element {
  const api = useChatSessionCommands({
    session: props.session,
    system: (text) => props.seen.words.push(text),
    restore: () => {},
    clearLog: () => {},
    effects: () => ({ notify: () => {} }),
    recordPrompt: () => {},
    bashSink: {
      start: (): string => {
        props.seen.order.push("open");
        return "bash-1";
      },
      append: (_id: string, piece: string): void => {
        props.seen.order.push("piece");
        props.seen.pieces.push(piece);
      },
      finish: (_id: string, run: BashRun): void => {
        props.seen.order.push("close");
        props.seen.answers.push(run);
      },
    },
    sessionStartedAt: () => {},
  });

  props.onReady(api);
  return <div />;
}

// The probe stands once, and the commands it hands back are the window's own.
function standing(
  session: () => ChatSession | null,
  seen: Seen,
): {
  commands: ChatSessionCommands;
  close(): void;
} {
  let api: ChatSessionCommands | null = null;
  const root = createTestRoot();
  root.render(
    <CommandProbe
      session={session}
      seen={seen}
      onReady={(ready) => (api = ready)}
    />,
  );

  return {
    commands: api!,
    close: () => root.unmount(),
  };
}

const settled = async (): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, 0));

describe("a command line the window ran", () => {
  test("its output reaches the log row as the command writes it", async () => {
    const { session, spawned } = stubChatSession({
      bashPieces: ["12 pass\n", " 0 fail\n"],
      bashAnswer: "12 pass\n 0 fail\n",
    });
    const seen = seenOf();
    const window = standing(() => session, seen);

    window.commands.runBash("bun test");
    await settled();
    window.close();

    expect(spawned).toEqual(["bun test"]);

    // The row opened before the command wrote, took each piece, and closed with
    // the answer the line came back with.
    expect(seen.order).toEqual(["open", "piece", "piece", "close"]);
    expect(seen.pieces).toEqual(["12 pass\n", " 0 fail\n"]);
    expect(seen.answers[0]!.output).toBe("12 pass\n 0 fail\n");
    expect(seen.answers[0]!.exitCode).toBe(0);
    expect(seen.words).toEqual([]);
  });

  test("stopping what runs reaches the command line, by either press", () => {
    const { session, stops } = stubChatSession();
    const seen = seenOf();
    const window = standing(() => session, seen);

    window.commands.stopBash();
    window.commands.abort();
    window.close();

    // The row's own control and the window's stop press both reach the session.
    expect(stops).toHaveLength(2);
    expect(seen.order).toEqual([]);
  });

  test("a line asked for with no session standing is said, and opens no row", async () => {
    const seen = seenOf();
    const window = standing(() => null, seen);

    window.commands.runBash("bun test");
    await settled();
    window.close();

    expect(seen.order).toEqual([]);
    expect(seen.words).toEqual(["Agent not ready — try again in a moment"]);
  });
});
