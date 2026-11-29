import type { Command, WallEnd } from "../model/commands";
import { freshIds, type NodeId, type WallId } from "../model/ids";
import type { Node, Project } from "../model/project";
import { mm, vec2, type Vec2 } from "../model/units";
import type { Snap } from "./snap";
import { typedMm } from "./typedLength";

export type WallTool = { mode: "idle" } | { mode: "drawing"; start: Snap; typed: string };

export type WallToolEvent =
  | { type: "click"; at: Snap }
  | { type: "typeLength"; text: string }
  | { type: "commitLength"; toward: Vec2 }
  | { type: "cancel" };

export type WallToolStep = { tool: WallTool; command: Command | null };

export const newWall = { thickness: mm(150), height: mm(2600) };

const idle: WallTool = { mode: "idle" };

export function liveTool(project: Project, tool: WallTool): WallTool {
  if (tool.mode === "idle" || tool.start.kind !== "node") return tool;
  const node: Node | undefined = project.nodes[tool.start.node];
  if (node === undefined) return idle;
  if (samePoint(node.at, tool.start.at)) return tool;
  return { ...tool, start: { ...tool.start, at: node.at } };
}

export function typedEnd(start: Vec2, toward: { x: number; y: number }, typed: string): Vec2 | null {
  const length = typedMm(typed);
  const dx = toward.x - start.x;
  const dy = toward.y - start.y;
  const distance = Math.hypot(dx, dy);
  if (length === null || distance === 0) return null;
  return vec2(Math.round(start.x + (dx / distance) * length) + 0, Math.round(start.y + (dy / distance) * length) + 0);
}

export function wallToolStep(project: Project, current: WallTool, event: WallToolEvent): WallToolStep {
  const tool = liveTool(project, current);
  const stay = { tool, command: null };
  switch (event.type) {
    case "cancel":
      return { tool: idle, command: null };
    case "click":
      if (tool.mode === "idle") return { tool: { mode: "drawing", start: event.at, typed: "" }, command: null };
      return drawWall(project, tool.start, event.at) ?? stay;
    case "typeLength":
      if (tool.mode === "idle") return stay;
      return { tool: { ...tool, typed: event.text }, command: null };
    case "commitLength": {
      if (tool.mode === "idle") return stay;
      const end = typedEnd(tool.start.at, event.toward, tool.typed);
      if (end === null) return stay;
      return drawWall(project, tool.start, { kind: "grid", at: end, axis: null }) ?? stay;
    }
  }
}

function drawWall(project: Project, start: Snap, end: Snap): WallToolStep | null {
  if (samePoint(start.at, end.at)) return null;
  const startNode = existingNode(project, start);
  const endNode = existingNode(project, end);
  if (startNode !== null && endNode !== null && wallBetween(project, startNode, endNode)) return null;

  const [first, second] = freshIds<NodeId>(project.nodes, "n", 2);
  const [wallId] = freshIds<WallId>(project.walls, "w", 1);
  const from: WallEnd = startNode !== null ? { node: startNode } : { at: start.at, nodeId: first };
  const toId = startNode !== null ? first : second;
  const to: WallEnd = endNode !== null ? { node: endNode } : { at: end.at, nodeId: toId };
  const command: Command = { type: "addWall", wallId, from, to, ...newWall };
  if (endNode !== null) return { tool: idle, command };
  return { tool: { mode: "drawing", start: { kind: "node", at: end.at, node: toId }, typed: "" }, command };
}

function existingNode(project: Project, snap: Snap): NodeId | null {
  if (snap.kind === "node" && Object.hasOwn(project.nodes, snap.node)) return snap.node;
  return Object.values<Node>(project.nodes).find((node) => samePoint(node.at, snap.at))?.id ?? null;
}

function wallBetween(project: Project, p: NodeId, q: NodeId): boolean {
  return Object.values(project.walls).some((wall) => (wall.a === p && wall.b === q) || (wall.a === q && wall.b === p));
}

function samePoint(a: Vec2, b: Vec2): boolean {
  return a.x === b.x && a.y === b.y;
}
