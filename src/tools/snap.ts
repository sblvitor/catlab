import type { NodeId } from "../model/ids";
import type { Node, Project } from "../model/project";
import { mm, type Mm, type Vec2 } from "../model/units";

export type Point = { x: number; y: number };

export type Snap = { kind: "node"; at: Vec2; node: NodeId } | { kind: "grid"; at: Vec2; axis: "horizontal" | "vertical" | null };

export type SnapInput = {
  cursor: Point;
  nodes: Project["nodes"];
  anchor: Vec2 | null;
  tolerance: number;
  grid: Mm;
};

export function snapPoint({ cursor, nodes, anchor, tolerance, grid }: SnapInput): Snap {
  let nearest: Node | null = null;
  let best = tolerance;
  for (const node of Object.values<Node>(nodes)) {
    const distance = Math.hypot(node.at.x - cursor.x, node.at.y - cursor.y);
    if (distance <= best) {
      nearest = node;
      best = distance;
    }
  }
  if (nearest !== null) return { kind: "node", at: nearest.at, node: nearest.id };

  const round = (value: number) => mm(Math.round(value / grid) * grid + 0);
  if (anchor !== null) {
    const dx = Math.abs(cursor.x - anchor.x);
    const dy = Math.abs(cursor.y - anchor.y);
    if (dy <= tolerance && dy <= dx) return { kind: "grid", at: { x: round(cursor.x), y: anchor.y }, axis: "horizontal" };
    if (dx <= tolerance) return { kind: "grid", at: { x: anchor.x, y: round(cursor.y) }, axis: "vertical" };
  }
  return { kind: "grid", at: { x: round(cursor.x), y: round(cursor.y) }, axis: null };
}
