import { describe, expect, test } from "bun:test";
import type { EventPayload } from "@gpuix/native";
import {
  addInputListener,
  createWindowKeyHandler,
  setNewSessionHandler,
} from "./window";

const press = (name: string, ctrl = false): EventPayload =>
  ({
    elementId: 0,
    eventType: "keyDown",
    key: name,
    modifiers: { ctrl, shift: false, alt: false, cmd: false },
    isHeld: false,
  }) as EventPayload;

describe("the window answers a keystroke once", () => {
  test("the first scope that answers the press keeps it", () => {
    const heard: string[] = [];
    const stopFront = addInputListener((event) => {
      heard.push("front");
      return event.key === "escape";
    });
    const stopBack = addInputListener(() => {
      heard.push("back");
      return false;
    });

    const onKey = createWindowKeyHandler();
    onKey(press("escape"));
    expect(heard).toEqual(["front"]);

    // The assertion counts one press: the press above is already accounted for.
    heard.length = 0;
    onKey(press("a"));
    expect(heard).toEqual(["front", "back"]);

    stopFront();
    stopBack();
  });

  test("a scope holding the keyboard answers the window's own chord", () => {
    const started: string[] = [];
    setNewSessionHandler(() => started.push("session"));

    // A window chord is a global shortcut, and a local scope holding the
    // keyboard spends it on its own work: no session starts behind the band.
    const stopBand = addInputListener(
      (event) => event.key === "n" && event.modifiers?.ctrl === true,
    );

    createWindowKeyHandler()(press("n", true));
    expect(started).toEqual([]);

    stopBand();

    // With no scope in front of it, the window starts the session as it always did.
    createWindowKeyHandler()(press("n", true));
    expect(started).toEqual(["session"]);

    setNewSessionHandler(undefined);
  });

  test("a scope that drops the listener answers no more presses", () => {
    const heard: string[] = [];
    const stop = addInputListener(() => {
      heard.push("once");
      return true;
    });
    stop();

    createWindowKeyHandler()(press("a"));
    expect(heard).toEqual([]);
  });
});
