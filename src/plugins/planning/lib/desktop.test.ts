import { describe, expect, test } from "bun:test";

import {
  DESKTOP_APP,
  DESKTOP_COMMAND,
  DESKTOP_ENTRY,
  MAX_NOTICE_CHARS,
  desktopArguments,
  desktopTitleOf,
  noticeTextOf,
  sendDesktopNotice,
  type DesktopRunner,
} from "./desktop";

function recorded(answer: { ok: true } | { ok: false; error: string }): {
  run: DesktopRunner;
  calls: { command: string; args: string[]; env: NodeJS.ProcessEnv }[];
} {
  const calls: { command: string; args: string[]; env: NodeJS.ProcessEnv }[] =
    [];
  return {
    calls,
    run: (command, args, env) => {
      calls.push({ command, args: [...args], env });
      return Promise.resolve(answer);
    },
  };
}

const SESSION = { DBUS_SESSION_BUS_ADDRESS: "unix:path=/run/user/1000/bus" };

describe("noticeTextOf", () => {
  test("a notice is one line however it was written", () => {
    expect(noticeTextOf("folding the clock\n\tout of the write-downs  ")).toBe(
      "folding the clock out of the write-downs",
    );
  });

  test("a notice longer than a notice is cut, and says so with the ellipsis", () => {
    const cut = noticeTextOf(
      "fold ".repeat(20) + "the clock out of the write-downs".repeat(20),
    );

    expect(cut.endsWith("…")).toBe(true);
    expect(cut).toHaveLength(MAX_NOTICE_CHARS + 1);
  });
});

describe("desktopTitleOf", () => {
  test("the window's folder names the notice", () => {
    expect(desktopTitleOf("/home/knoopx/Projects/gpuix-apps/mu")).toBe("mu");
    expect(desktopTitleOf("/tmp/work/")).toBe("work");
  });

  test("a window with no folder falls back to the app", () => {
    expect(desktopTitleOf("/")).toBe(DESKTOP_APP);
    expect(desktopTitleOf("")).toBe(DESKTOP_APP);
  });
});

describe("desktopArguments", () => {
  test("the tone decides how loud the desktop is", () => {
    const quiet = desktopArguments("mu", "Building.", "progress");
    const done = desktopArguments("mu", "Built.", "milestone");
    const loud = desktopArguments("mu", "The build broke.", "warning");

    expect(quiet).toContain("--urgency=low");
    expect(quiet).toContain("--expire-time=4000");
    expect(done).toContain("--urgency=normal");
    expect(done).toContain("--expire-time=8000");
    expect(loud).toContain("--urgency=critical");

    expect(loud).toContain("--expire-time=0");
  });

  test("the notice says who sent it and which mark to wear", () => {
    const args = desktopArguments("mu", "Built.", "milestone");

    expect(args).toContain(`--app-name=${DESKTOP_APP}`);
    expect(args).toContain(`--hint=string:desktop-entry:${DESKTOP_ENTRY}`);
  });

  test("the title and the message stand after the option list closes", () => {
    const args = desktopArguments("mu", "--force is not a flag", "progress");
    const split = args.indexOf("--");

    expect(split).toBeGreaterThan(-1);
    expect(args.slice(split + 1)).toEqual(["mu", "--force is not a flag"]);
  });
});

describe("sendDesktopNotice", () => {
  test("a desktop that took it is a delivery", async () => {
    const { run, calls } = recorded({ ok: true });
    const delivery = await sendDesktopNotice("Deployed.", "milestone", {
      run,
      env: SESSION,
      cwd: "/home/knoopx/Projects/api",
    });

    expect(delivery.state).toBe("sent");
    expect(delivery.note).toBe("");
    expect(calls).toHaveLength(1);
    expect(calls[0]?.command).toBe(DESKTOP_COMMAND);
    expect(calls[0]?.args).toContain("api");
    expect(calls[0]?.args.at(-1)).toBe("Deployed.");
  });

  test("a window with no desktop session is a skip, and nothing starts", async () => {
    const { run, calls } = recorded({ ok: true });
    const delivery = await sendDesktopNotice("Deployed.", "milestone", {
      run,
      env: { PATH: "/bin" },
    });

    expect(delivery.state).toBe("skipped");
    expect(delivery.note).toContain("no desktop session");
    expect(calls).toHaveLength(0);
  });

  test("a notice with nothing in it asks the desktop for nothing", async () => {
    const { run, calls } = recorded({ ok: true });
    const delivery = await sendDesktopNotice("   ", "progress", {
      run,
      env: SESSION,
    });

    expect(delivery.state).toBe("skipped");
    expect(delivery.note).toContain("nothing to say");
    expect(calls).toHaveLength(0);
  });

  test("a program that refuses the job says so in its own words", async () => {
    const { run } = recorded({
      ok: false,
      error: "notify-send refused it (exit 1)",
    });
    const delivery = await sendDesktopNotice("Deployed.", "warning", {
      run,
      env: SESSION,
    });

    expect(delivery.state).toBe("failed");
    expect(delivery.note).toBe("notify-send refused it (exit 1)");
  });

  test("the notification program never inherits mu's loader paths", async () => {
    const { run, calls } = recorded({ ok: true });
    await sendDesktopNotice("Deployed.", "progress", {
      run,
      env: {
        ...SESSION,
        NODE_PATH: "/nix/store/x/lib/node_modules",
        NAPI_RS_NATIVE_LIBRARY_PATH: "/nix/store/x/gpuix-native.node",
      },
    });

    const env = calls[0]?.env ?? {};
    expect(env.NODE_PATH).toBeUndefined();
    expect(env.NAPI_RS_NATIVE_LIBRARY_PATH).toBeUndefined();
    expect(env.DBUS_SESSION_BUS_ADDRESS).toBe(SESSION.DBUS_SESSION_BUS_ADDRESS);
  });
});
