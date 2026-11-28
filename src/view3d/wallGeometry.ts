import { openingRect, wallDirection, wallEnds, wallLength } from "../model/geometry";
import type { NodeId } from "../model/ids";
import type { Project, Wall, WallRect, WallSide } from "../model/project";

export type Vec3 = [number, number, number];

export type WallStructure = Pick<Project, "nodes" | "walls" | "openings">;

export function planToWorld(x: number, y: number, elevation: number): Vec3 {
  return [x / 1000, elevation / 1000, -y / 1000];
}

export function wallFrame(project: Pick<Project, "nodes">, wall: Wall) {
  const { a } = wallEnds(project, wall);
  const d = wallDirection(project, wall);
  return {
    point: (offset: number, elevation: number, towardLeft: number): Vec3 =>
      planToWorld(a.x + offset * d.x - towardLeft * d.y, a.y + offset * d.y + towardLeft * d.x, elevation),
    toWall: ([x, elevation, z]: Vec3) => {
      const dx = x * 1000 - a.x;
      const dy = -z * 1000 - a.y;
      return { offset: dx * d.x + dy * d.y, elevation: elevation * 1000, towardLeft: dy * d.x - dx * d.y };
    },
    rotationY: Math.atan2(d.y, d.x),
  };
}

export function sideSign(side: WallSide): 1 | -1 {
  return side === "left" ? 1 : -1;
}

export type WallGrid = {
  offsets: number[];
  elevations: number[];
  solidByColumn: boolean[][];
};

export function wallGrid(length: number, height: number, holes: WallRect[]): WallGrid {
  const offsets = breakpoints(length, holes.flatMap((h) => [h.offset, h.offset + h.width]));
  const elevations = breakpoints(height, holes.flatMap((h) => [h.elevation, h.elevation + h.height]));
  const solidByColumn = offsets.slice(1).map((nextOffset, col) => {
    const u = (offsets[col] + nextOffset) / 2;
    return elevations.slice(1).map((nextElevation, row) => {
      const v = (elevations[row] + nextElevation) / 2;
      return !holes.some((h) => u > h.offset && u < h.offset + h.width && v > h.elevation && v < h.elevation + h.height);
    });
  });
  return { offsets, elevations, solidByColumn };
}

function breakpoints(max: number, cuts: number[]): number[] {
  const clamped = cuts.map((c) => Math.min(Math.max(c, 0), max));
  return [...new Set([0, max, ...clamped])].sort((p, q) => p - q);
}

export type FaceExtent = { start: number; end: number };

export function wallFaceExtents(project: WallStructure, wall: Wall): Record<WallSide, FaceExtent> {
  const length = wallLength(project, wall);
  const face = (side: WallSide): FaceExtent => {
    const faceOffset = (sideSign(side) * wall.thickness) / 2;
    return {
      start: miterSetback(project, wall, wall.a, faceOffset),
      end: length - miterSetback(project, wall, wall.b, faceOffset),
    };
  };
  return { left: face("left"), right: face("right") };
}

const minMiterSine = Math.sin((15 * Math.PI) / 180);

function miterSetback(project: WallStructure, wall: Wall, node: NodeId, faceOffset: number): number {
  const other = cornerPartner(project, wall, node);
  if (other === undefined) return 0;
  const u = awayFrom(project, wall, node);
  const v = awayFrom(project, other, node);
  const cross = u.x * v.y - u.y * v.x;
  if (Math.abs(cross) < minMiterSine) return 0;
  const offsetLeftOfAway = node === wall.a ? faceOffset : -faceOffset;
  const otherOffsetLeftOfAway = (-Math.sign(offsetLeftOfAway) * other.thickness) / 2;
  return (offsetLeftOfAway * (u.x * v.x + u.y * v.y) - otherOffsetLeftOfAway) / cross;
}

function cornerPartner(project: WallStructure, wall: Wall, node: NodeId): Wall | undefined {
  const walls = Object.values(project.walls).filter((x) => x.a === node || x.b === node);
  if (walls.length !== 2) return undefined;
  return walls[0] === wall ? walls[1] : walls[0];
}

function awayFrom(project: Pick<Project, "nodes">, wall: Wall, node: NodeId): { x: number; y: number } {
  const d = wallDirection(project, wall);
  return wall.a === node ? d : { x: -d.x, y: -d.y };
}

export type WallMesh = { positions: Float32Array; indices: Uint32Array };

export function wallMesh(project: WallStructure, wall: Wall): WallMesh {
  const holes = Object.values(project.openings)
    .filter((o) => o.wallId === wall.id)
    .map(openingRect);
  const { offsets, elevations, solidByColumn } = wallGrid(wallLength(project, wall), wall.height, holes);
  const extents = wallFaceExtents(project, wall);
  const frame = wallFrame(project, wall);
  const half = wall.thickness / 2;

  const faceOffsets = (side: WallSide) => {
    const { start, end } = extents[side];
    const last = offsets.length - 1;
    return offsets.map((u, k) => (k === 0 ? start : k === last ? end : Math.min(Math.max(u, start), end)));
  };
  const left = faceOffsets("left");
  const right = faceOffsets("right");
  const isSolid = (col: number, row: number) => solidByColumn[col]?.[row] ?? false;

  const positions: number[] = [];
  const indices: number[] = [];
  const outwardQuad = (corners: [number, number, number][], outward: Vec3) => {
    const points = corners.map(([offset, elevation, towardLeft]) => frame.point(offset, elevation, towardLeft));
    const [p0, p1, p2, p3] = points;
    if (dot(crossVec(sub(p2, p0), sub(p3, p1)), outward) < 0) points.reverse();
    const base = positions.length / 3;
    for (const p of points) positions.push(...p);
    indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
  };
  const alongWall = sub(frame.point(1, 0, 0), frame.point(0, 0, 0));
  const towardLeft = sub(frame.point(0, 0, 1), frame.point(0, 0, 0));
  const up: Vec3 = [0, 1, 0];
  const scale = (p: Vec3, s: number): Vec3 => [p[0] * s, p[1] * s, p[2] * s];

  for (let col = 0; col < offsets.length - 1; col++) {
    for (let row = 0; row < elevations.length - 1; row++) {
      if (!isSolid(col, row)) continue;
      const [bottom, top] = [elevations[row], elevations[row + 1]];
      outwardQuad([[left[col], bottom, half], [left[col + 1], bottom, half], [left[col + 1], top, half], [left[col], top, half]], towardLeft);
      outwardQuad(
        [[right[col], bottom, -half], [right[col + 1], bottom, -half], [right[col + 1], top, -half], [right[col], top, -half]],
        scale(towardLeft, -1),
      );
    }
  }
  for (let columnEdge = 0; columnEdge < offsets.length; columnEdge++) {
    for (let row = 0; row < elevations.length - 1; row++) {
      const solidBefore = isSolid(columnEdge - 1, row);
      if (solidBefore === isSolid(columnEdge, row)) continue;
      const [bottom, top] = [elevations[row], elevations[row + 1]];
      outwardQuad(
        [[left[columnEdge], bottom, half], [right[columnEdge], bottom, -half], [right[columnEdge], top, -half], [left[columnEdge], top, half]],
        scale(alongWall, solidBefore ? 1 : -1),
      );
    }
  }
  for (let rowEdge = 0; rowEdge < elevations.length; rowEdge++) {
    for (let col = 0; col < offsets.length - 1; col++) {
      const solidBelow = isSolid(col, rowEdge - 1);
      if (solidBelow === isSolid(col, rowEdge)) continue;
      const elevation = elevations[rowEdge];
      outwardQuad(
        [[left[col], elevation, half], [left[col + 1], elevation, half], [right[col + 1], elevation, -half], [right[col], elevation, -half]],
        scale(up, solidBelow ? 1 : -1),
      );
    }
  }
  return { positions: new Float32Array(positions), indices: new Uint32Array(indices) };
}

function sub(p: Vec3, q: Vec3): Vec3 {
  return [p[0] - q[0], p[1] - q[1], p[2] - q[2]];
}

function crossVec(p: Vec3, q: Vec3): Vec3 {
  return [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]];
}

function dot(p: Vec3, q: Vec3): number {
  return p[0] * q[0] + p[1] * q[1] + p[2] * q[2];
}
