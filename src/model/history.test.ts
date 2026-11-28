import { describe, expect, it } from "vitest";
import type { Command } from "./commands";
import { canRedo, canUndo, createHistory, execute, redo, undo } from "./history";
import { nodeId } from "./ids";
import { sampleProject } from "./sample";
import { vec2 } from "./units";

const move = (x: number): Command => ({ type: "moveNode", nodeId: nodeId("n1"), to: vec2(x, 0) });

describe("history", () => {
  it("round-trips execute, undo and redo", () => {
    const done = execute(createHistory(sampleProject), move(-500));
    const undone = undo(done);
    expect(undone.present).toBe(sampleProject);
    expect([canUndo(undone), canRedo(undone)]).toEqual([false, true]);
    const redone = redo(undone);
    expect(redone.present).toEqual(done.present);
    expect([canUndo(redone), canRedo(redone)]).toEqual([true, false]);
  });

  it("clears redo when a new command runs after undo", () => {
    const branched = execute(undo(execute(createHistory(sampleProject), move(-500))), move(-200));
    expect(canRedo(branched)).toBe(false);
    expect(branched.present.nodes[nodeId("n1")].at).toEqual(vec2(-200, 0));
  });

  it("ignores commands that change nothing and undo or redo with nothing to do", () => {
    const history = createHistory(sampleProject);
    expect(execute(history, move(0))).toBe(history);
    expect(undo(history)).toBe(history);
    expect(redo(history)).toBe(history);
  });
});
