import { describe, expect, test } from "bun:test";

import { lexicalShapeOf } from "../../core/lib/lenses/command";
import { lensesFiredFor } from "../../lenses/lib/engine";
import { commitLens } from "./commit";
import type { LensInput } from "../../core/lib/lenses/types";
import type { ToolPaintRow } from "../../core/lib/ui/toolRowPaint";

const input = (command: string, text: string): LensInput => ({
  command,
  shape: lexicalShapeOf(command),
  label: "",
  lines: text.split("\n"),
});

const ONE = [
  "commit 89eab0de2ba0bcdd47a9ab5ede5882ae27977367",
  "Author: Victor Martinez <knoopx@gmail.com>",
  "Date:   Mon Oct 26 21:28:35 2026 +0100",
  "",
  "    feat(inputs): add mu and opensnitch-ui-gtk4 and wire their modules",
  "",
  "    - flake.nix declares both inputs, overlays pkgs.mu and pkgs.opensnitch-ui-gtk4",
  "    - flake.lock records the two new inputs and the nxpkgs, home-manager, disko",
  "    - modules/home-manager/programs/mu.nix installs the mu desktop client",
  "    - hosts/desktop/home-manager/opensnitch-ui starts the GTK4 UI on a socket",
  "    - hosts/desktop/services/default.nix enables opensnitchd",
].join("\n");

const rowsOf = (command: string, text: string): readonly ToolPaintRow[] => {
  const read = commitLens.read(input(command, text));
  const block = read?.blocks[0];
  if (block?.kind !== "rows") throw new Error("expected rows");
  return block.rows;
};

describe("a commit", () => {
  test("the header is the row: the hash, the words, and who and when under them", () => {
    const read = commitLens.read(
      input("git show --stat 89eab0de2 | head", ONE),
    );
    const rows = rowsOf("git show --stat 89eab0de2 | head", ONE);

    expect(rows).toHaveLength(1);
    expect(rows[0]?.id).toBe("89eab0de");
    expect(rows[0]?.primary).toBe(
      "feat(inputs): add mu and opensnitch-ui-gtk4 and wire their modules",
    );
    expect(rows[0]?.secondary).toBe("Victor Martinez · 2026-10-26 21:28");
    expect(read?.caption).toBe("1 commit");
    expect(read?.consumed).toBe(ONE.split("\n").length);
  });

  test("the git stamp and jj's arrive as one sortable column", () => {
    expect(rowsOf("git show @-", ONE)[0]?.secondary).toContain(
      "2026-10-26 21:28",
    );

    const jj = rowsOf(
      "jj show",
      [
        "commit   8b3c1d2e4f5a69788796a5b4c3d2e1f098765432",
        "Change-ID: kpzqvrwxrolyqpmwqkpuzwvtormuoyrx",
        "Author:  knoopx <knoopx@gmail.com (knoopx)>",
        "Date:    2026-10-26 21:28:35 +0100",
        "",
        "    feat(inputs): add mu and opensnitch-ui-gtk4",
      ].join("\n"),
    );
    expect(jj[0]?.secondary).toBe("knoopx · 2026-10-26 21:28");
  });

  test("the message's bullets ride the row that carries them", () => {
    const rows = rowsOf("git show 89eab0de2", ONE);
    expect(rows[0]?.members).toEqual([
      "- flake.nix declares both inputs, overlays pkgs.mu and pkgs.opensnitch-ui-gtk4",
      "- flake.lock records the two new inputs and the nxpkgs, home-manager, disko",
      "- modules/home-manager/programs/mu.nix installs the mu desktop client",
      "- hosts/desktop/home-manager/opensnitch-ui starts the GTK4 UI on a socket",
      "- hosts/desktop/services/default.nix enables opensnitchd",
    ]);
  });

  test("a message longer than the row's budget folds, and says how much", () => {
    const long = [
      "commit 89eab0de2ba0bcdd47a9ab5ede5882ae27977367",
      "Author: Victor Martinez <knoopx@gmail.com>",
      "Date:   Mon Oct 26 21:28:35 2026 +0100",
      "",
      "    feat(inputs): add mu and opensnitch-ui-gtk4 and wire their modules",
      "",
      ...Array.from(
        { length: 11 },
        (_unused, at) => `    - note ${String(at + 1)}`,
      ),
    ].join("\n");

    const read = commitLens.read(input("git show 89eab0de2", long));
    const rows = rowsOf("git show 89eab0de2", long);

    expect(rows[0]?.members).toHaveLength(8);
    expect(read?.caption).toBe("1 commit · 3 message lines folded");
    expect(read?.folded).toBe(3);
  });

  test("a branch standing on the commit names the row where a reader meets it", () => {
    const onARef = rowsOf(
      "git log -1",
      [
        "commit 89eab0de2ba0bcdd47a9ab5ede5882ae27977367 (HEAD -> main, origin/main)",
        "Author: Victor Martinez <knoopx@gmail.com>",
        "Date:   Mon Oct 26 21:28:35 2026 +0100",
        "",
        "    feat(inputs): add mu and opensnitch-ui-gtk4",
      ].join("\n"),
    );

    expect(onARef[0]?.badge).toBe("main");
    expect(onARef[0]?.badgeOn).toBe("lead");
    expect(rowsOf("git show 89eab0de2", ONE)[0]?.badge).toBe("");
  });

  test("a commit with no message says so, in quiet ink", () => {
    const rows = rowsOf(
      "git log -1",
      [
        "commit 89eab0de2ba0bcdd47a9ab5ede5882ae27977367",
        "Author: Victor Martinez <knoopx@gmail.com>",
        "Date:   Mon Oct 26 21:28:35 2026 +0100",
      ].join("\n"),
    );

    expect(rows[0]?.primary).toBe("(no description)");
    expect(rows[0]?.primaryMuted).toBe(true);
  });

  test("a long-form log is one row per commit, and it says who wrote them", () => {
    const log = [
      "commit 89eab0de2ba0bcdd47a9ab5ede5882ae27977367 (HEAD -> main)",
      "Author: Victor Martinez <knoopx@gmail.com>",
      "Date:   Mon Oct 26 21:28:35 2026 +0100",
      "",
      "    feat(inputs): add mu and opensnitch-ui-gtk4 and wire their modules",
      "",
      "commit 4faea922b7c1d0e2f3a4b5c6d7e8f90123456789",
      "Author: Someone Else <other@example.com>",
      "Date:   Sun Oct 25 09:02:11 2026 +0100",
      "",
      "    fix(core): hand a jump back's pictures back to the composer",
      "",
      "    - the composer kept the plate it took",
      "",
    ].join("\n");

    const read = commitLens.read(input("git log -2", log));
    const rows = rowsOf("git log -2", log);

    expect(rows).toHaveLength(2);
    expect(rows[0]?.id).toBe("89eab0de");
    expect(rows[1]?.id).toBe("4faea922");
    expect(rows[1]?.members).toEqual(["- the composer kept the plate it took"]);
    expect(read?.caption).toBe("2 commits · 2 authors");
  });

  test("what the commit says is one answer, and its files or patch the next", () => {
    const stat = [
      ONE,
      "",
      " flake.lock                                  | 26 ++++++++++++++++++++",
      " flake.nix                                   | 14 ++++++++++++",
      "      hosts/desktop/home-manager/opensnitch-ui.nix |  8 ++++++++",
      " 3 files changed, 48 insertions(+), 2 deletions(-)",
    ].join("\n");

    expect(lensesFiredFor("git show --stat 89eab0de2", ONE)).toEqual([
      "commit",
    ]);
    expect(lensesFiredFor("git show --stat 89eab0de2", stat)).toEqual([
      "commit",
      "stat",
    ]);

    const patch = [
      "commit 89eab0de2ba0bcdd47a9ab5ede5882ae27977367",
      "Author: Victor Martinez <knoopx@gmail.com>",
      "Date:   Mon Oct 26 21:28:35 2026 +0100",
      "",
      "    feat(inputs): add mu and opensnitch-ui-gtk4",
      "",
      "diff --git a/flake.nix b/flake.nix",
      "index 1111111..2222222 100644",
      "--- a/flake.nix",
      "+++ b/flake.nix",
      "@@ -1,3 +1,5 @@",
      " {",
      '+  mu.url = "github:gpuix-apps/mu";',
      "+ }",
    ].join("\n");

    expect(lensesFiredFor("git show 89eab0de2", patch)).toEqual([
      "commit",
      "patch",
    ]);

    // A deep path hangs deeper than a message does, and the count column keeps
    // it out of the message: the third stat line above stays a changed file.
    const read = commitLens.read(input("git show --stat 89eab0de2", stat));
    expect(read?.consumed).toBe(ONE.split("\n").length + 1);
  });

  test("a listing that opens with any other word is not a commit", () => {
    const procs = [
      "2761129 /run/current-system/sw/bin/bash -c cd /tmp && rg -n 'views'",
      "2761130 /run/current-system/sw/bin/bash -c cd /tmp && rg -n 'slots.views'",
    ].join("\n");

    expect(commitLens.match(input("pgrep -af smoke.log", procs))).toBe(0);
    expect(commitLens.read(input("pgrep -af smoke.log", procs))).toBeNull();

    const bare = "commit 89eab0de2ba0bcdd47a9ab5ede5882ae27977367";
    expect(commitLens.match(input("git show 89eab0de2", bare))).toBe(0);
  });

  test("the command that logs the commit makes the reading sure", () => {
    expect(
      commitLens.match(input("git show 89eab0de2", ONE)),
    ).toBeGreaterThanOrEqual(0.9);
    expect(commitLens.match(input("cat commit.txt", ONE))).toBeLessThan(0.9);
  });
});
