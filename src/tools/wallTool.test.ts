import { describe, expect, it } from "vitest";
import { apply, type Command } from "../model/commands";
import { wallEnds, wallLength } from "../model/geometry";
import { nodeId } from "../model/ids";
import type { Project } from "../model/project";
import { sampleProject } from "../model/sample";
import { mm, vec2 } from "../model/units";
import { snapPoint } from "./snap";
import { liveTool, wallToolStep, type WallTool, type WallToolEvent } from "./wallTool";

const empty: Project = { version: 1, nodes: {}, walls: {}, openings: {}, zones: {}, pieces: {} };
const idle: WallTool = { mode: "idle" };

type Action = (project: Project, tool: WallTool) => WallToolEvent;

const click =
  (x: number, y: number): Action =>
  (project, tool) => {
    const anchor = tool.mode === "drawing" ? tool.start.at : null;
    return { type: "click", at: snapPoint({ cursor: { x, y }, nodes: project.nodes, anchor, tolerance: 100, grid: mm(100) }) };
  };
const type = (text: string): Action => () => ({ type: "typeLength", text });
const enter = (x: number, y: number): Action => () => ({ type: "commitLength", toward: vec2(x, y) });
const escape: Action = () => ({ type: "cancel" });

function drive(project: Project, ...actions: Action[]) {
  let tool = idle;
  const commands: Command[] = [];
  for (const action of actions) {
    const step = wallToolStep(project, tool, action(project, tool));
    tool = step.tool;
    if (step.command !== null) {
      commands.push(step.command);
      project = apply(project, step.command);
    }
  }
  return { project, tool, commands };
}

const segments = (project: Project) =>
  Object.values(project.walls).map((wall) => {
    const { a, b } = wallEnds(project, wall);
    return [a.x, a.y, b.x, b.y];
  });

describe("wall tool", () => {
  it("draws a 4 x 3 m rectangle by clicks and closes it on the first corner", () => {
    const { project, tool, commands } = drive(empty, click(30, -40), click(3980, 20), click(4040, 2960), click(-10, 3030), click(60, 50));
    expect(commands).toHaveLength(4);
    expect(tool).toEqual(idle);
    expect(Object.keys(project.nodes)).toHaveLength(4);
    expect(segments(project)).toEqual([
      [0, 0, 4000, 0],
      [4000, 0, 4000, 3000],
      [4000, 3000, 0, 3000],
      [0, 3000, 0, 0],
    ]);
  });

  it("keeps drawing from the new corner with an empty buffer", () => {
    const { tool } = drive(empty, click(0, 0), type("12"), click(4000, 0));
    expect(tool).toMatchObject({ mode: "drawing", start: { kind: "node", at: vec2(4000, 0) }, typed: "" });
  });

  it("draws a wall of the typed length toward the cursor", () => {
    const { project, tool } = drive(empty, click(6000, 0), type("3000"), enter(6010, 4000));
    const [wall] = Object.values(project.walls);
    expect(Math.round(wallLength(project, wall))).toBe(3000);
    expect(segments(project)).toEqual([[6000, 0, 6007, 3000]]);
    expect(tool).toMatchObject({ mode: "drawing", start: { at: vec2(6007, 3000) }, typed: "" });
  });

  it("rounds a typed decimal length, with a comma or a point, to whole millimetres", () => {
    expect(segments(drive(empty, click(0, 0), type("2500,6"), enter(4000, 0)).project)).toEqual([[0, 0, 2501, 0]]);
    expect(segments(drive(empty, click(0, 0), type("2500.4"), enter(0, 4000)).project)).toEqual([[0, 0, 0, 2500]]);
  });

  it("ignores Enter with an empty or zero buffer, or with the cursor on the start", () => {
    for (const actions of [[enter(1000, 0)], [type("0"), enter(1000, 0)], [type("500"), enter(6000, 0)]]) {
      const { commands, tool } = drive(empty, click(6000, 0), ...actions);
      expect(commands).toEqual([]);
      expect(tool.mode).toBe("drawing");
    }
  });

  it("refuses a second wall between the same two corners, in either direction", () => {
    for (const [from, to] of [[click(0, 0), click(4000, 0)], [click(4000, 0), click(0, 0)]]) {
      const { project, commands, tool } = drive(sampleProject, from, to);
      expect(commands).toEqual([]);
      expect(project).toBe(sampleProject);
      expect(tool.mode).toBe("drawing");
    }
  });

  it("ignores a zero-length wall", () => {
    const { commands, tool } = drive(empty, click(6000, 0), click(6020, 30));
    expect(commands).toEqual([]);
    expect(tool).toMatchObject({ mode: "drawing", start: { at: vec2(6000, 0) } });
  });

  it("reuses the corner a typed wall lands on and ends the chain there", () => {
    const { project, tool } = drive(sampleProject, click(0, -2000), type("2000"), enter(0, 500));
    expect(Object.keys(project.nodes)).toHaveLength(5);
    expect(Object.values(project.walls).filter((w) => w.b === nodeId("n1"))).toHaveLength(2);
    expect(tool).toEqual(idle);
  });

  it("goes idle when undo removes the corner it was drawing from", () => {
    const { project, tool } = drive(empty, click(0, 0), click(4000, 0));
    expect(liveTool(project, tool).mode).toBe("drawing");
    expect(liveTool(empty, tool)).toEqual(idle);
    expect(wallToolStep(empty, tool, { type: "typeLength", text: "3" }).tool).toEqual(idle);
  });

  it("follows a corner that moves while drawing from it", () => {
    const { tool } = drive(sampleProject, click(4000, 0));
    const moved = apply(sampleProject, { type: "moveNode", nodeId: nodeId("n2"), to: vec2(4500, 0) });
    expect(liveTool(moved, tool)).toMatchObject({ start: { at: vec2(4500, 0) } });
  });

  it("stops on Escape and adds nothing", () => {
    const { commands, tool } = drive(empty, click(0, 0), type("300"), escape, click(1000, 0));
    expect(commands).toEqual([]);
    expect(tool).toMatchObject({ mode: "drawing", start: { at: vec2(1000, 0) } });
  });
});
