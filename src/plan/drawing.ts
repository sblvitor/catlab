import { wallDirection, wallEnds, wallFaceExtents } from "../model/geometry";
import type { NodeId } from "../model/ids";
import type { Node, Project, Wall } from "../model/project";
import type { Point } from "./view";

export type Segment = [Point, Point];

export function wallFootprint(project: Pick<Project, "nodes" | "walls">, wall: Wall): Point[] {
  const { a } = wallEnds(project, wall);
  const d = wallDirection(project, wall);
  const { left, right } = wallFaceExtents(project, wall);
  const half = wall.thickness / 2;
  const at = (offset: number, towardLeft: number) => ({ x: a.x + offset * d.x - towardLeft * d.y, y: a.y + offset * d.y + towardLeft * d.x });
  return [at(left.start, half), at(left.end, half), at(right.end, -half), at(right.start, -half)];
}

export type Dimension = { line: Segment; extensions: Segment[]; ticks: Segment[]; label: string; text: { at: Point; angle: number } };

export type DimensionStyle = { start: number; offset: number; tick: number; textGap: number };

export function dimension(a: Point, b: Point, awayFrom: Point, style: DimensionStyle): Dimension {
  const length = Math.hypot(b.x - a.x, b.y - a.y);
  const u = { x: (b.x - a.x) / length, y: (b.y - a.y) / length };
  const left = { x: -u.y, y: u.x };
  const towardCentre = (awayFrom.x - (a.x + b.x) / 2) * left.x + (awayFrom.y - (a.y + b.y) / 2) * left.y;
  const side = towardCentre < 0 ? 1 : -1;
  const out = (p: Point, distance: number) => ({ x: p.x + left.x * side * distance, y: p.y + left.y * side * distance });
  const slash = { x: (u.x + left.x) * style.tick * Math.SQRT1_2, y: (u.y + left.y) * style.tick * Math.SQRT1_2 };
  const tick = (p: Point): Segment => [
    { x: p.x - slash.x, y: p.y - slash.y },
    { x: p.x + slash.x, y: p.y + slash.y },
  ];
  const p = out(a, style.offset);
  const q = out(b, style.offset);
  const angle = (Math.atan2(-u.y, u.x) * 180) / Math.PI;
  return {
    line: [p, q],
    extensions: [
      [out(a, style.start), out(a, style.offset + style.tick)],
      [out(b, style.start), out(b, style.offset + style.tick)],
    ],
    ticks: [tick(p), tick(q)],
    label: String(Math.round(length)),
    text: { at: out({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, style.offset + style.textGap), angle: readable(angle) },
  };
}

function readable(angle: number): number {
  if (angle >= 90) return angle - 180;
  if (angle < -90) return angle + 180;
  return angle + 0;
}

export function roomCentres(project: Pick<Project, "nodes" | "walls">): Map<NodeId, Point> {
  const neighbours = new Map<NodeId, NodeId[]>();
  for (const wall of Object.values(project.walls)) {
    neighbours.set(wall.a, [...(neighbours.get(wall.a) ?? []), wall.b]);
    neighbours.set(wall.b, [...(neighbours.get(wall.b) ?? []), wall.a]);
  }
  const centres = new Map<NodeId, Point>();
  for (const node of Object.values<Node>(project.nodes)) {
    if (centres.has(node.id)) continue;
    const room = [node.id];
    const seen = new Set(room);
    for (let i = 0; i < room.length; i++) {
      for (const next of neighbours.get(room[i]) ?? []) {
        if (!seen.has(next)) {
          seen.add(next);
          room.push(next);
        }
      }
    }
    const points = room.map((id) => project.nodes[id].at);
    const centre = { x: points.reduce((s, p) => s + p.x, 0) / points.length, y: points.reduce((s, p) => s + p.y, 0) / points.length };
    for (const id of room) centres.set(id, centre);
  }
  return centres;
}
