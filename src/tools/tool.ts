import { apply, type Command } from "../model/commands";
import { oppositeSide } from "../model/geometry";
import { lookup, type Project, type WallSide } from "../model/project";
import { insideSides } from "../model/room";
import { mm, type Vec2 } from "../model/units";
import { placeCommand, placement, presets, wallAt, type Placeable, type Placement, type PlacementProblem } from "./placeTool";
import { snapPoint, type Point, type Snap } from "./snap";
import { typeKey } from "./typedLength";
import { liveTool, typedEnd, wallToolStep, type WallTool, type WallToolEvent } from "./wallTool";

export type Tool = { kind: "select" } | { kind: "wall"; wall: WallTool } | { kind: "place"; what: Placeable; typed: string };

/** A position in plan millimetres. `tolerance` is the snap reach in mm at the view's current scale. */
export type Pointer = { at: Point; tolerance: number };

export type ToolStep = { tool: Tool; command: Command | null };

export type WallSegment = { start: Vec2; end: Vec2; outside: WallSide; label: string };

export type ToolPreview =
  | { kind: "none" }
  | { kind: "wall"; snap: Snap; segment: WallSegment | null }
  | { kind: "place"; placement: Placement | null };

export const selectTool: Tool = { kind: "select" };
export const wallIdle: Tool = { kind: "wall", wall: { mode: "idle" } };

const grid = mm(100);
const none: ToolPreview = { kind: "none" };

export function toolClick(project: Project, tool: Tool, pointer: Pointer): ToolStep {
  switch (tool.kind) {
    case "select":
      return { tool, command: null };
    case "wall": {
      const wall = liveTool(project, tool.wall);
      return wallStep(project, wall, { type: "click", at: snapAt(project, wall, pointer) });
    }
    case "place": {
      const placed = placeAt(project, tool, pointer);
      const command = placed && placeCommand(project, placed);
      return command === null ? { tool, command } : { tool: { ...tool, typed: "" }, command };
    }
  }
}

export function toolKey(project: Project, tool: Tool, key: string, pointer: Pointer | null): ToolStep | null {
  switch (tool.kind) {
    case "select":
      return null;
    case "place": {
      if (key === "Escape") return { tool: selectTool, command: null };
      if (key === "Backspace") return { tool: { ...tool, typed: tool.typed.slice(0, -1) }, command: null };
      const typed = typeKey(tool.typed, key);
      return typed === null ? null : { tool: { ...tool, typed }, command: null };
    }
    case "wall": {
      const wall = liveTool(project, tool.wall);
      if (key === "Escape") return wall.mode === "idle" ? { tool: selectTool, command: null } : wallStep(project, wall, { type: "cancel" });
      if (wall.mode === "idle") return null;
      const typed = typeKey(wall.typed, key);
      if (typed !== null) return wallStep(project, wall, { type: "typeLength", text: typed });
      if (key === "Backspace") return wallStep(project, wall, { type: "typeLength", text: wall.typed.slice(0, -1) });
      if (key === "Enter" && pointer !== null) return wallStep(project, wall, { type: "commitLength", toward: snapAt(project, wall, pointer).at });
      return null;
    }
  }
}

export function toolPreview(project: Project, tool: Tool, pointer: Pointer | null): ToolPreview {
  if (pointer === null) return none;
  switch (tool.kind) {
    case "select":
      return none;
    case "place":
      return { kind: "place", placement: placeAt(project, tool, pointer) };
    case "wall": {
      const wall = liveTool(project, tool.wall);
      const snap = snapAt(project, wall, pointer);
      return { kind: "wall", snap, segment: wall.mode === "drawing" ? wallSegment(project, wall, snap) : null };
    }
  }
}

export function toolHint(project: Project, tool: Tool, preview: ToolPreview): string {
  switch (tool.kind) {
    case "select":
      return "Clique numa parede, abertura, zona ou peça no 3D para selecionar";
    case "wall": {
      const wall = liveTool(project, tool.wall);
      if (wall.mode === "idle") return "Clique para começar uma parede · Esc volta a Selecionar";
      if (wall.typed === "") return "Clique o próximo canto ou digite o comprimento (mm) · Esc encerra";
      return `Comprimento: ${wall.typed} mm · Enter confirma · Esc encerra`;
    }
    case "place": {
      const problem = preview.kind === "place" ? preview.placement?.problem : null;
      if (problem) return problemText(project, problem);
      const action = `pôr a ${noun(tool.what)}`;
      if (tool.typed === "") return `Clique numa parede para ${action} · digite a largura (mm) · Esc volta a Selecionar`;
      return `Largura: ${tool.typed} mm · clique numa parede para ${action} · Esc volta a Selecionar`;
    }
  }
}

function wallStep(project: Project, wall: WallTool, event: WallToolEvent): ToolStep {
  const step = wallToolStep(project, wall, event);
  return { tool: { kind: "wall", wall: step.tool }, command: step.command };
}

function snapAt(project: Project, wall: WallTool, pointer: Pointer): Snap {
  const anchor = wall.mode === "drawing" ? wall.start.at : null;
  return snapPoint({ cursor: pointer.at, nodes: project.nodes, anchor, tolerance: pointer.tolerance, grid });
}

function placeAt(project: Project, tool: Extract<Tool, { kind: "place" }>, pointer: Pointer): Placement | null {
  const hit = wallAt(project, pointer.at, pointer.tolerance);
  return hit && placement(project, tool.what, hit, tool.typed);
}

function wallSegment(project: Project, wall: Extract<WallTool, { mode: "drawing" }>, snap: Snap): WallSegment | null {
  const start = wall.start.at;
  const end = wall.typed === "" ? snap.at : (typedEnd(start, snap.at, wall.typed) ?? snap.at);
  if (start.x === end.x && start.y === end.y) return null;
  const event: WallToolEvent = wall.typed === "" ? { type: "click", at: snap } : { type: "commitLength", toward: snap.at };
  const { command } = wallToolStep(project, wall, event);
  const outside = command?.type === "addWall" ? oppositeSide(insideSides(apply(project, command))[command.wallId]) : "right";
  const label = wall.typed === "" ? String(Math.round(Math.hypot(end.x - start.x, end.y - start.y))) : wall.typed;
  return { start, end, outside, label };
}

const noun = (what: Placeable) => presets[what].label.toLowerCase();

function problemText(project: Project, problem: PlacementProblem): string {
  switch (problem.kind) {
    case "no-room":
      return "Não cabe nesta parede";
    case "taller-than-wall":
      return "Mais alta que a parede";
    case "overlaps-opening":
      return `Sobrepõe a ${noun(lookup(project.openings, problem.openingId).kind)}`;
  }
}
