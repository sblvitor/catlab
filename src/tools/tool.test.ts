import { describe, expect, it } from "vitest";
import { apply, type Command } from "../model/commands";
import { wallEnds } from "../model/geometry";
import { openingId } from "../model/ids";
import type { Project } from "../model/project";
import { sampleProject } from "../model/sample";
import { selectTool, toolClick, toolHint, toolKey, toolPreview, wallIdle, type Pointer, type Tool } from "./tool";

const empty: Project = { version: 1, nodes: {}, walls: {}, openings: {}, zones: {}, pieces: {} };
const at = (x: number, y: number): Pointer => ({ at: { x, y }, tolerance: 100 });

type Input = { click: Pointer } | { key: string; pointer?: Pointer };
const click = (x: number, y: number): Input => ({ click: at(x, y) });
const key = (k: string, pointer: Pointer | null = null): Input => ({ key: k, ...(pointer && { pointer }) });
const typed = (text: string): Input[] => [...text].map((k) => key(k));

function drive(project: Project, tool: Tool, ...inputs: Input[]) {
  const commands: Command[] = [];
  const ignored: string[] = [];
  for (const input of inputs) {
    const step = "click" in input ? toolClick(project, tool, input.click) : toolKey(project, tool, input.key, input.pointer ?? null);
    if (step === null) {
      if ("key" in input) ignored.push(input.key);
      continue;
    }
    tool = step.tool;
    if (step.command !== null) {
      commands.push(step.command);
      project = apply(project, step.command);
    }
  }
  return { project, tool, commands, ignored, hint: (pointer: Pointer | null = null) => toolHint(project, tool, toolPreview(project, tool, pointer)) };
}

const segments = (project: Project) =>
  Object.values(project.walls).map((wall) => {
    const { a, b } = wallEnds(project, wall);
    return [a.x, a.y, b.x, b.y];
  });

describe("wall tool", () => {
  it("draws a closed 4 x 3 m room by clicks, snapping to the grid and to the first corner", () => {
    const run = drive(empty, wallIdle, click(30, -40), click(3980, 20), click(4040, 2960), click(-10, 3030), click(60, 50));
    expect(run.commands.map((c) => c.type)).toEqual(["addWall", "addWall", "addWall", "addWall"]);
    expect(segments(run.project)).toEqual([
      [0, 0, 4000, 0],
      [4000, 0, 4000, 3000],
      [4000, 3000, 0, 3000],
      [0, 3000, 0, 0],
    ]);
    expect(run.hint()).toBe("Clique para começar uma parede · Esc volta a Selecionar");
  });

  it("draws a wall of a typed length toward the pointer on Enter", () => {
    const run = drive(empty, wallIdle, click(0, 0), ...typed("3500"), key("Enter", at(900, 30)));
    expect(segments(run.project)).toEqual([[0, 0, 3500, 0]]);
    expect(run.hint()).toBe("Clique o próximo canto ou digite o comprimento (mm) · Esc encerra");
  });

  it("edits the typed length with Backspace and shows it in the hint", () => {
    const run = drive(empty, wallIdle, click(0, 0), ...typed("12"), key("Backspace"), ...typed("50"));
    expect(run.hint()).toBe("Comprimento: 150 mm · Enter confirma · Esc encerra");
  });

  it("ignores Enter without a pointer, and digits and other keys while idle", () => {
    const drawing = drive(empty, wallIdle, click(0, 0), ...typed("3000"), key("Enter"));
    expect(drawing.commands).toEqual([]);
    expect(drive(empty, wallIdle, key("4"), key("Enter", at(100, 0)), key("f")).ignored).toEqual(["4", "Enter", "f"]);
  });

  it("stops drawing on Esc, then leaves for Selecionar on a second Esc", () => {
    const once = drive(empty, wallIdle, click(0, 0), key("Escape"));
    expect(once.tool).toEqual(wallIdle);
    expect(drive(empty, wallIdle, click(0, 0), key("Escape"), key("Escape")).tool).toEqual(selectTool);
  });
});

describe("wall preview", () => {
  it("draws nothing while idle except the snap", () => {
    expect(toolPreview(empty, wallIdle, at(1234, 40))).toEqual({ kind: "wall", snap: { kind: "grid", at: { x: 1200, y: 0 }, axis: null }, segment: null });
  });

  it("stretches a segment from the last corner to the snapped pointer, labelled with its length", () => {
    const { project, tool } = drive(empty, wallIdle, click(0, 0));
    expect(toolPreview(project, tool, at(2030, 60))).toMatchObject({ segment: { start: { x: 0, y: 0 }, end: { x: 2000, y: 0 }, label: "2000" } });
  });

  it("uses the typed length for the segment end and label", () => {
    const { project, tool } = drive(empty, wallIdle, click(0, 0), ...typed("1500"));
    expect(toolPreview(project, tool, at(0, 4000))).toMatchObject({ segment: { start: { x: 0, y: 0 }, end: { x: 0, y: 1500 }, label: "1500" } });
  });

  it("puts the dimension outside the room the wall would close", () => {
    const { project, tool } = drive(empty, wallIdle, click(0, 0), click(4000, 0), click(4000, 3000), click(0, 3000));
    expect(toolPreview(project, tool, at(0, 0))).toMatchObject({ segment: { start: { x: 0, y: 3000 }, end: { x: 0, y: 0 }, outside: "right" } });
  });

  it("has nothing to show without a pointer", () => {
    expect(toolPreview(empty, wallIdle, null)).toEqual({ kind: "none" });
  });
});

describe("place tool", () => {
  const door: Tool = { kind: "place", what: "door", typed: "" };

  it("adds a door at the pointer on a wall and clears the typed width", () => {
    const run = drive(sampleProject, door, ...typed("900"), click(2500, 40));
    expect(run.commands).toEqual([
      {
        type: "addOpening",
        opening: expect.objectContaining({ kind: "door", wallId: "w1", rect: { offset: 2050, width: 900, height: 2100 } }),
      },
    ]);
    expect(run.tool).toEqual(door);
  });

  it("adds a blocked zone on the side of the wall the pointer is on", () => {
    const run = drive(sampleProject, { kind: "place", what: "zone", typed: "" }, click(2500, 120));
    expect(run.commands).toEqual([{ type: "addZone", zone: expect.objectContaining({ kind: "wall", wallId: "w1", side: "left" }) }]);
  });

  it("refuses a placement with a problem and names it in the hint", () => {
    const run = drive(sampleProject, door, click(800, 0));
    expect(run.commands).toEqual([]);
    expect(toolPreview(sampleProject, door, at(800, 0))).toMatchObject({ placement: { problem: { kind: "overlaps-opening", openingId: openingId("door") } } });
    expect(run.hint(at(800, 0))).toBe("Sobrepõe a porta");
  });

  it("does nothing off a wall", () => {
    expect(drive(sampleProject, door, click(2000, 1500)).commands).toEqual([]);
    expect(toolPreview(sampleProject, door, at(2000, 1500))).toEqual({ kind: "place", placement: null });
  });

  it("shows the typed width in the hint and returns to Selecionar on Esc", () => {
    expect(drive(sampleProject, door, ...typed("75"), key("Backspace"), key("0")).hint()).toBe(
      "Largura: 70 mm · clique numa parede para pôr a porta · Esc volta a Selecionar",
    );
    expect(drive(sampleProject, door, key("Escape")).tool).toEqual(selectTool);
  });
});

describe("select tool", () => {
  it("emits nothing and leaves every key to the shell", () => {
    const run = drive(sampleProject, selectTool, click(2000, 0), key("4"), key("Escape"), key("Enter", at(0, 0)));
    expect(run.commands).toEqual([]);
    expect(run.ignored).toEqual(["4", "Escape", "Enter"]);
    expect(toolPreview(sampleProject, selectTool, at(2000, 0))).toEqual({ kind: "none" });
    expect(run.hint()).toBe("Clique numa parede, abertura, zona ou peça no 3D para selecionar");
  });
});
