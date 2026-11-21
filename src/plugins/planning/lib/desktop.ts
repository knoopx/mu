import { runProgram } from "../../../utils/launcher";
import { withoutMuLoaderEnv } from "../../core/lib/utils/loaderEnv";

export type NoticeTone = "progress" | "milestone" | "warning";

export const DESKTOP_TONES: Readonly<
  Record<NoticeTone, { urgency: string; expireMs: number }>
> = {
  progress: { urgency: "low", expireMs: 4_000 },
  milestone: { urgency: "normal", expireMs: 8_000 },
  warning: { urgency: "critical", expireMs: 0 },
};

export const DESKTOP_COMMAND = "notify-send";

export const DESKTOP_APP = "mu";

export const DESKTOP_ENTRY = "net.knoopx.mu";

export const DESKTOP_CAP_MS = 2_000;

export const MAX_NOTICE_CHARS = 240;

export type DesktopState = "sent" | "skipped" | "failed";

export interface DesktopDelivery {
  state: DesktopState;

  note: string;
}

export type DesktopRunner = (
  command: string,
  args: readonly string[],
  env: NodeJS.ProcessEnv,
  capMs: number,
) => Promise<{ ok: true } | { ok: false; error: string }>;

export interface DesktopWiring {
  run?: DesktopRunner;

  env?: NodeJS.ProcessEnv;

  cwd?: string;

  capMs?: number;
}

export function noticeTextOf(message: string): string {
  const flat = (message ?? "").replace(/\s+/g, " ").trim();
  if (flat.length <= MAX_NOTICE_CHARS) return flat;

  return `${flat.slice(0, MAX_NOTICE_CHARS).trimEnd()}…`;
}

export function desktopTitleOf(cwd: string): string {
  const segments = (cwd ?? "").split("/").filter((part) => part !== "");
  const folder = segments.at(-1) ?? "";
  return folder === "" ? DESKTOP_APP : folder;
}

export function desktopArguments(
  title: string,
  message: string,
  tone: NoticeTone,
): string[] {
  const loud = DESKTOP_TONES[tone];
  return [
    `--app-name=${DESKTOP_APP}`,
    `--hint=string:desktop-entry:${DESKTOP_ENTRY}`,
    `--urgency=${loud.urgency}`,
    `--expire-time=${String(loud.expireMs)}`,
    "--",
    title,
    message,
  ];
}

function hasSessionBus(env: NodeJS.ProcessEnv): boolean {
  return (env.DBUS_SESSION_BUS_ADDRESS ?? "").trim() !== "";
}

export async function sendDesktopNotice(
  message: string,
  tone: NoticeTone,
  wiring: DesktopWiring = {},
): Promise<DesktopDelivery> {
  const env = wiring.env ?? process.env;
  const capMs = wiring.capMs ?? DESKTOP_CAP_MS;
  const run = wiring.run ?? runProgram;

  const text = noticeTextOf(message);
  if (text === "")
    return { state: "skipped", note: "the notice had nothing to say" };

  if (!hasSessionBus(env))
    return { state: "skipped", note: "no desktop session to reach" };

  const args = desktopArguments(
    desktopTitleOf(wiring.cwd ?? process.cwd()),
    text,
    tone,
  );
  const answer = await run(
    DESKTOP_COMMAND,
    args,
    withoutMuLoaderEnv(env),
    capMs,
  );

  return answer.ok
    ? { state: "sent", note: "" }
    : { state: "failed", note: answer.error };
}
