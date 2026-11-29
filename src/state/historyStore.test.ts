import { describe, expect, it, vi } from "vitest";
import type { Command } from "../model/commands";
import { nodeId, wallId } from "../model/ids";
import { sampleProject } from "../model/sample";
import { vec2 } from "../model/units";
import { createHistoryStore } from "./historyStore";

const move = (x: number): Command => ({ type: "moveNode", nodeId: nodeId("n1"), to: vec2(x, 0) });

function setup() {
  const store = createHistoryStore(sampleProject);
  const listener = vi.fn();
  const unsubscribe = store.subscribe(listener);
  return { store, listener, unsubscribe };
}

describe("history store", () => {
  it("applies a command and notifies subscribers", () => {
    const { store, listener } = setup();
    store.execute(move(-500));
    expect(store.getSnapshot().present.nodes[nodeId("n1")].at).toEqual(vec2(-500, 0));
    expect(listener).toHaveBeenCalledOnce();
  });

  it("throws on an invalid command and leaves the state and subscribers alone", () => {
    const { store, listener } = setup();
    const before = store.getSnapshot();
    expect(() => store.execute({ type: "deleteWall", wallId: wallId("missing") })).toThrow();
    expect(store.getSnapshot()).toBe(before);
    expect(listener).not.toHaveBeenCalled();
  });

  it("does not notify for a command that changes nothing", () => {
    const { store, listener } = setup();
    const before = store.getSnapshot();
    store.execute(move(0));
    expect(store.getSnapshot()).toBe(before);
    expect(listener).not.toHaveBeenCalled();
  });

  it("undoes and redoes, and ignores undo or redo with nothing to do", () => {
    const { store, listener } = setup();
    store.redo();
    store.undo();
    expect(listener).not.toHaveBeenCalled();

    store.execute(move(-500));
    const moved = store.getSnapshot().present;
    store.undo();
    expect(store.getSnapshot().present).toBe(sampleProject);
    store.redo();
    expect(store.getSnapshot().present).toBe(moved);
    expect(listener).toHaveBeenCalledTimes(3);
  });

  it("loads a project as a fresh history that undo cannot leave", () => {
    const { store, listener } = setup();
    store.execute(move(-500));
    const opened = { ...sampleProject, pieces: {} };
    store.load(opened);
    expect(store.getSnapshot()).toEqual({ past: [], present: opened, future: [] });
    store.undo();
    expect(store.getSnapshot().present).toBe(opened);
    expect(listener).toHaveBeenCalledTimes(2);
  });

  it("stops notifying after unsubscribe", () => {
    const { store, listener, unsubscribe } = setup();
    unsubscribe();
    store.execute(move(-500));
    expect(listener).not.toHaveBeenCalled();
  });
});
