import { sideSign, wallDirection, wallEnds, wallFaceExtents } from "../model/geometry";
import type { NodeId } from "../model/ids";
import type { Node, Opening, Project, Wall, WallSide } from "../model/project";
import type { Point } from "./view";

export type Segment = [Point, Point];

type Span = { offset: number; width: number };

export function alongWall(project: Pick<Project, "nodes">, wall: Wall) {
  const { a } = wallEnds(project, wall);
  const d = wallDirection(project, wall);
  return (along: number, towardLeft: number): Point => ({ x: a.x + along * d.x - towardLeft * d.y, y: a.y + along * d.y + towardLeft * d.x });
}

export function wallFootprint(project: Pick<Project, "nodes" | "walls">, wall: Wall): Point[] {
  const at = alongWall(project, wall);
  const { left, right } = wallFaceExtents(project, wall);
  const half = wall.thickness / 2;
  return [at(left.start, half), at(left.end, half), at(right.end, -half), at(right.start, -half)];
}

export type OpeningSymbol = { cut: Point[]; lines: Point[][] };

const arcSteps = 16;

export function openingSymbol(
  project: Pick<Project, "nodes">,
  wall: Wall,
  kind: Opening["kind"],
  { offset, width }: Span,
  room: Point,
  bleed: number,
): OpeningSymbol {
  const at = alongWall(project, wall);
  const half = wall.thickness / 2;
  const end = offset + width;
  const cut = [at(offset, half + bleed), at(end, half + bleed), at(end, -half - bleed), at(offset, -half - bleed)];
  const jambs = [
    [at(offset, half), at(offset, -half)],
    [at(end, half), at(end, -half)],
  ];
  switch (kind) {
    case "window":
      return { cut, lines: [...jambs, [at(offset, half), at(end, half)], [at(offset, -half), at(end, -half)], [at(offset, 0), at(end, 0)]] };
    case "door": {
      const { a } = wallEnds(project, wall);
      const d = wallDirection(project, wall);
      const s = (room.y - a.y) * d.x - (room.x - a.x) * d.y >= 0 ? 1 : -1;
      const arc = Array.from({ length: arcSteps + 1 }, (_, i) => {
        const angle = (i / arcSteps) * (Math.PI / 2);
        return at(offset + width * Math.sin(angle), s * (half + width * Math.cos(angle)));
      });
      return { cut, lines: [...jambs, [at(offset, s * half), at(offset, s * (half + width))], arc] };
    }
  }
}

export function zoneStrip(project: Pick<Project, "nodes">, wall: Wall, side: WallSide, { offset, width }: Span, depth: number): Point[] {
  const at = alongWall(project, wall);
  const face = sideSign(side) * (wall.thickness / 2);
  const out = face + sideSign(side) * depth;
  return [at(offset, face), at(offset + width, face), at(offset + width, out), at(offset, out)];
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
