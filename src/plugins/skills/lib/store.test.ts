import { describe, expect, test } from "bun:test";
import { mkdtempSync } from "node:fs";
import { join } from "node:path";

import type { PluginSkill } from "../../core/lib/plugin/host";
import { SkillStore } from "./store";
import { RELATED_LIMIT } from "../constants";

const file = (): string =>
  join(mkdtempSync(join("/tmp", "mu-skill-store-")), "skills.db");

const SHIPPED: PluginSkill[] = [
  {
    plugin: "vcs",
    name: "jujutsu",
    description: "how this repository's change log is driven",
    body: "# Jujutsu\n\nUse `jj` subcommands; never `git status` here.",
    related: [],
  },
];

const storeOn = (
  path: string,
  overlay: () => PluginSkill[] = () => SHIPPED,
): SkillStore => new SkillStore(overlay, { db: path });

const keep = (name: string, body = "step one, then step two") => ({
  name,
  description: "how to do the thing",
  body,
  reason: "it took an hour to work out and it will be needed again",
});

describe("the skill store", () => {
  test("a page carries the names it is read with, and they survive the round trip", () => {
    const store = storeOn(file());

    store.write({
      ...keep("release-day", "tag, then freeze, then ship"),
      related: ["Deploy Freeze", "run-book", "run-book"],
    });

    const row = store.find("release-day");
    expect(row).not.toBeNull();

    expect(row?.related).toEqual(["deploy-freeze", "run-book"]);
    store.close();
  });

  test("a page that names more than a page is allowed is refused rather than cut", () => {
    const store = storeOn(file());

    const outcome = store.write({
      ...keep("everything"),
      related: Array.from(
        { length: RELATED_LIMIT + 3 },
        (_unused, at) => `page-${String(at)}`,
      ),
    });
    expect(outcome.status).toBe("rejected");
    if (outcome.status !== "rejected") return;
    expect(outcome.error).toContain("points at nothing");
    store.close();
  });

  test("a written page is a row, with its reason, and it outlives the window that wrote it", () => {
    const path = file();
    const store = storeOn(path);
    store.setSession("sess-7");

    const written = store.write(
      keep("deploy-freeze", "Tag first. Then `ops release --frozen`."),
    );
    expect(written).toEqual({
      status: "written",
      name: "deploy-freeze",
      version: 1,
    });
    store.close();

    const again = storeOn(path, () => []);
    const row = again.find("deploy-freeze");
    expect(row).not.toBeNull();
    if (row === null) return;
    expect(row).toMatchObject({
      origin: "written",
      version: 1,
      reason: "it took an hour to work out and it will be needed again",
      sessionId: "sess-7",
    });
    expect(row.body).toContain("ops release --frozen");
    again.close();
  });

  test("a page this build ships is never stored: take the overlay away and the name is gone", () => {
    const path = file();
    const store = storeOn(path);

    expect(store.find("jujutsu")).toMatchObject({
      origin: "build",
      plugin: "vcs",
    });
    expect(store.shelf()).toMatchObject({ built: 1, written: 0 });
    store.close();

    const bare = storeOn(path, () => []);
    expect(bare.find("jujutsu")).toBeNull();
    expect(bare.shelf()).toMatchObject({ built: 0, written: 0 });
    bare.close();
  });

  test("a shipped page owns its name, and neither writing nor forgetting reaches it", () => {
    const store = storeOn(file());

    const clash = store.write({
      ...keep("jujutsu"),
      overwrite: true,
      version: 1,
    });
    expect(clash.status).toBe("conflict");
    if (clash.status !== "conflict") return;
    expect(clash.why).toContain("vcs");
    expect(clash.why).toContain("shadowed");
    expect(clash.current).toMatchObject({ origin: "build" });

    const dropped = store.forget("jujutsu");
    expect(dropped.status).toBe("rejected");
    if (dropped.status !== "rejected") return;
    expect(dropped.error).toContain("own code");
    store.close();
  });

  test("replacing a page takes being asked for, and takes the version it read", () => {
    const store = storeOn(file());
    store.write(keep("run-book", "old steps"));

    const again = store.write(keep("run-book", "new steps"));
    expect(again.status).toBe("conflict");
    if (again.status !== "conflict") return;
    expect(again.why).toContain("overwrite");
    expect(again.current).toMatchObject({
      version: 1,
      description: "how to do the thing",
    });

    const stale = store.write({
      ...keep("run-book", "new steps"),
      overwrite: true,
      version: 1,
    });
    expect(stale.status).toBe("written");

    const tooLate = store.write({
      ...keep("run-book", "newest steps"),
      overwrite: true,
      version: 1,
    });
    expect(tooLate.status).toBe("conflict");
    if (tooLate.status !== "conflict") return;
    expect(tooLate.current).toMatchObject({ version: 2 });

    expect(store.find("run-book")?.body).toBe("new steps");
    store.close();
  });

  test("a write with nothing useful in it is refused by name", () => {
    const store = storeOn(file());

    expect(store.write({ ...keep("Run Book!"), description: "x" }).status).toBe(
      "written",
    );
    expect(store.find("run-book")).not.toBeNull();

    const noLine = store.write({ ...keep("notes"), description: "   " });
    expect(noLine.status).toBe("rejected");
    if (noLine.status !== "rejected") return;
    expect(noLine.error).toContain("one line");

    const noReason = store.write({ ...keep("notes2"), reason: "" });
    expect(noReason.status).toBe("rejected");
    if (noReason.status !== "rejected") return;
    expect(noReason.error).toContain("reason");
    store.close();
  });

  test("a search reaches the body, weighs a name above prose, and cuts a snippet", () => {
    const store = storeOn(file());
    store.write(
      keep(
        "billing-service",
        "the billing service is owned by the payments team",
      ),
    );
    store.write({
      ...keep("release-day", "before the freeze, restart the billing service"),
      description: "how a release is landed here",
    });

    const found = store.search("billing service", 8);
    expect(found.stored).toBe(2);

    expect(found.hits[0].row.name).toBe("billing-service");
    expect(found.hits[0].snippet).toContain("billing");
    store.close();
  });

  test("the build's own pages are searched too, and the answer says which is which", () => {
    const store = storeOn(file());
    store.write(keep("change-log", "how to read the change log in this repo"));

    const found = store.search("change log", 8);
    expect(found.built).toBe(1);
    expect(found.stored).toBe(1);
    expect(found.total).toBe(2);

    const origins = found.hits.map((hit) => hit.row.origin);
    expect(origins).toContain("build");
    expect(origins).toContain("written");
    store.close();
  });

  test("a query with no searchable word matches nothing rather than everything", () => {
    const store = storeOn(file());
    store.write(keep("run-book"));
    expect(store.search("??", 8)).toMatchObject({ hits: [], total: 0 });
    store.close();
  });

  test("reading a page moves it up the shelf, because the index has a budget", () => {
    const store = storeOn(file());
    store.write(keep("first-page"));
    store.write(keep("second-page"));

    const before = store.shelf().rows.filter((row) => row.origin === "written");
    expect(before[0].name).toBe("second-page");

    store.open("first-page");
    const after = store.shelf().rows.filter((row) => row.origin === "written");
    expect(after[0].name).toBe("first-page");
    expect(after[0].accessCount).toBe(1);
    store.close();
  });

  test("a written page can be dropped, and dropping it twice says what is left", () => {
    const store = storeOn(file());
    store.write(keep("run-book"));
    const read = store.find("run-book");
    if (read === null) throw new Error("the page should be there");

    expect(store.forget("run-book", read.version)).toMatchObject({
      status: "forgotten",
      name: "run-book",
    });
    expect(store.find("run-book")).toBeNull();

    const twice = store.forget("run-book");
    expect(twice.status).toBe("not-found");
    if (twice.status !== "not-found") return;
    expect(twice.names).toEqual(["jujutsu"]);
    store.close();
  });

  describe("a page's past", () => {
    test("every write leaves a version, and the page as it stood is read back with it", () => {
      const store = storeOn(file());
      store.setSession("sess-7");

      store.write(keep("release-day", "tag, then `ops release`"));
      store.write({
        ...keep("release-day", "tag, then freeze, then ship"),
        overwrite: true,
        version: 1,
      });

      const past = store.revisionsOf("release-day");
      expect(past.error).toBe("");

      expect(
        past.revisions.map((entry) => [entry.version, entry.action]),
      ).toEqual([
        [2, "replace"],
        [1, "write"],
      ]);

      expect(past.revisions[0]?.body).toContain("freeze, then ship");
      expect(past.revisions[1]?.body).toContain("`ops release`");
      expect(past.revisions[0]?.writeReason).toBe(
        "it took an hour to work out and it will be needed again",
      );
      expect(past.revisions[0]?.sessionId).toBe("sess-7");
      store.close();
    });

    test("a dropped page leaves a version carrying what it said, and its row goes", () => {
      const store = storeOn(file());
      store.write(keep("run-book", "restart the socket before the service"));
      const read = store.find("run-book");
      if (read === null) throw new Error("the page should be there");

      expect(store.forget("run-book", read.version)).toMatchObject({
        status: "forgotten",
      });
      expect(store.find("run-book")).toBeNull();
      expect(store.shelf().written).toBe(0);

      const past = store.revisionsOf("run-book").revisions;
      expect(past.map((entry) => entry.action)).toEqual(["forget", "write"]);

      expect(past[0]).toMatchObject({ version: 2, sessionId: "" });
      expect(past[0]?.body).toContain("restart the socket");
      store.close();
    });

    test("a name written again after a drop continues its numbering instead of colliding", () => {
      const store = storeOn(file());
      store.write(keep("run-book", "the old procedure"));
      store.forget("run-book");

      const again = store.write(keep("run-book", "the procedure, rewritten"));
      expect(again).toMatchObject({ status: "written", version: 3 });

      const past = store.revisionsOf("run-book").revisions;
      expect(past.map((entry) => [entry.version, entry.action])).toEqual([
        [3, "write"],
        [2, "forget"],
        [1, "write"],
      ]);

      expect(store.find("run-book")?.body).toContain("rewritten");
      expect(past[2]?.body).toContain("the old procedure");
      store.close();
    });

    test("a long past is read with a bound, newest first", () => {
      const store = storeOn(file());
      store.write(keep("release-day", "step one"));
      for (let version = 2; version <= 9; version += 1)
        store.write({
          ...keep("release-day", `step ${String(version)}`),
          overwrite: true,
          version: version - 1,
        });

      const two = store.revisionsOf("release-day", 2).revisions;
      expect(two).toHaveLength(2);

      expect(two.map((entry) => entry.version)).toEqual([9, 8]);
      store.close();
    });

    test("a page this build ships has no past, and the answer invents none", () => {
      const store = storeOn(file());

      expect(store.revisionsOf("jujutsu")).toEqual({
        error: "",
        revisions: [],
      });
      store.close();
    });

    test("a window with no store says the reason, rather than answering with an empty past", () => {
      const store = new SkillStore(() => SHIPPED, { db: "" });
      const past = store.revisionsOf("run-book");
      expect(past.revisions).toEqual([]);
      expect(past.error).toContain("turned off");
    });
  });

  test("a window with no store says so, in every answer, rather than answering empty", () => {
    const store = new SkillStore(() => SHIPPED, { db: "" });

    const shelf = store.shelf();
    expect(shelf.error).toContain("turned off");

    expect(shelf.rows.map((row) => row.name)).toEqual(["jujutsu"]);

    const written = store.write(keep("run-book"));
    expect(written.status).toBe("rejected");
    if (written.status !== "rejected") return;
    expect(written.error).toBe(shelf.error);
  });
});
