import { openingRect, wallDirection, wallEnds, wallLength } from "../model/geometry";
import type { NodeId } from "../model/ids";
import type { Project, Wall, WallRect, WallSide } from "../model/project";

export type Vec3 = [number, number, number];

// Everything a wall's solid depends on. Pieces and zones never change it.
export type WallStructure = Pick<Project, "nodes" | "walls" | "openings">;

// The model is millimetres in plan (x, y) plus an elevation; the 3D world is metres with y up.
// Negating y keeps the mapping a rotation, so counter-clockwise in plan stays counter-clockwise from above.
export function toWorld(x: number, y: number, elevation: number): Vec3 {
  return [x / 1000, elevation / 1000, -y / 1000];
}

// Wall local frame: u along the wall from node a, v up, w toward the left side. The left face is at w = +thickness/2.
export function wallFrame(project: Pick<Project, "nodes">, wall: Wall) {
  const { a } = wallEnds(project, wall);
  const d = wallDirection(project, wall);
  return {
    point: (u: number, v: number, w: number): Vec3 => toWorld(a.x + u * d.x - w * d.y, a.y + u * d.y + w * d.x, v),
    // A box rotated by this about the world y axis has its x axis along u and its z axis along -w.
    rotationY: Math.atan2(d.y, d.x),
  };
}

export function sideSign(side: WallSide): 1 | -1 {
  return side === "left" ? 1 : -1;
}

export type WallGrid = {
  us: number[];
  vs: number[];
  // solid[i][j] is the cell between us[i]..us[i + 1] and vs[j]..vs[j + 1].
  solid: boolean[][];
};

export function wallGrid(length: number, height: number, holes: WallRect[]): WallGrid {
  const us = breakpoints(length, holes.flatMap((h) => [h.offset, h.offset + h.width]));
  const vs = breakpoints(height, holes.flatMap((h) => [h.elevation, h.elevation + h.height]));
  const solid = us.slice(1).map((u1, i) => {
    const u = (us[i] + u1) / 2;
    return vs.slice(1).map((v1, j) => {
      const v = (vs[j] + v1) / 2;
      return !holes.some((h) => u > h.offset && u < h.offset + h.width && v > h.elevation && v < h.elevation + h.height);
    });
  });
  return { us, vs, solid };
}

function breakpoints(max: number, cuts: number[]): number[] {
  const clamped = cuts.map((c) => Math.min(Math.max(c, 0), max));
  return [...new Set([0, max, ...clamped])].sort((p, q) => p - q);
}

export type FaceExtent = { start: number; end: number };

export function wallFaceExtents(project: WallStructure, wall: Wall): Record<WallSide, FaceExtent> {
  const length = wallLength(project, wall);
  const face = (side: WallSide): FaceExtent => {
    const w = (sideSign(side) * wall.thickness) / 2;
    return { start: miterSetback(project, wall, wall.a, w), end: length - miterSetback(project, wall, wall.b, w) };
  };
  return { left: face("left"), right: face("right") };
}

// How far the face at offset w (along the wall's left normal) starts past the node, measured along the wall
// away from the node. The face meets the other wall's face that bounds the same angular region around the node.
// Nodes without exactly two walls, and collinear walls, get a square end.
function miterSetback(project: WallStructure, wall: Wall, node: NodeId, w: number): number {
  const walls = Object.values(project.walls).filter((x) => x.a === node || x.b === node);
  if (walls.length !== 2) return 0;
  const other = walls[0] === wall ? walls[1] : walls[0];
  const u = awayFrom(project, wall, node);
  const v = awayFrom(project, other, node);
  const cross = u.x * v.y - u.y * v.x;
  if (Math.abs(cross) < 1e-9) return 0;
  // Offset along u's own left normal: the wall's left normal flips when u runs from b to a.
  const o = node === wall.a ? w : -w;
  // u's left face bounds the region swept counter-clockwise from u to v, which v's right face also bounds.
  const q = (-Math.sign(o) * other.thickness) / 2;
  return (o * (u.x * v.x + u.y * v.y) - q) / cross;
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
  const { us, vs, solid } = wallGrid(wallLength(project, wall), wall.height, holes);
  const extents = wallFaceExtents(project, wall);
  const frame = wallFrame(project, wall);
  const half = wall.thickness / 2;

  const columns = (side: WallSide) => {
    const { start, end } = extents[side];
    return us.map((u, k) => (k === 0 ? start : k === us.length - 1 ? end : Math.min(Math.max(u, start), end)));
  };
  const left = columns("left");
  const right = columns("right");
  const isSolid = (i: number, j: number) => solid[i]?.[j] ?? false;

  const positions: number[] = [];
  const indices: number[] = [];
  // Corners are wall-local [u, v, w]; the winding follows the outward direction.
  const quad = (corners: [number, number, number][], outward: Vec3) => {
    const points = corners.map(([u, v, w]) => frame.point(u, v, w));
    const [p0, p1, , p3] = points;
    const normal = crossVec(sub(p1, p0), sub(p3, p0));
    if (dot(normal, outward) < 0) points.reverse();
    const base = positions.length / 3;
    for (const p of points) positions.push(...p);
    indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
  };
  const dirU = sub(frame.point(1, 0, 0), frame.point(0, 0, 0));
  const dirW = sub(frame.point(0, 0, 1), frame.point(0, 0, 0));
  const up: Vec3 = [0, 1, 0];
  const scale = (p: Vec3, s: number): Vec3 => [p[0] * s, p[1] * s, p[2] * s];

  for (let i = 0; i < us.length - 1; i++) {
    for (let j = 0; j < vs.length - 1; j++) {
      if (!isSolid(i, j)) continue;
      const [v0, v1] = [vs[j], vs[j + 1]];
      quad([[left[i], v0, half], [left[i + 1], v0, half], [left[i + 1], v1, half], [left[i], v1, half]], dirW);
      quad([[right[i], v0, -half], [right[i + 1], v0, -half], [right[i + 1], v1, -half], [right[i], v1, -half]], scale(dirW, -1));
    }
  }
  // Side quads span the thickness wherever solidity changes across a cell boundary, the outer border included.
  for (let k = 0; k < us.length; k++) {
    for (let j = 0; j < vs.length - 1; j++) {
      const before = isSolid(k - 1, j);
      if (before === isSolid(k, j)) continue;
      const [v0, v1] = [vs[j], vs[j + 1]];
      quad([[left[k], v0, half], [right[k], v0, -half], [right[k], v1, -half], [left[k], v1, half]], scale(dirU, before ? 1 : -1));
    }
  }
  for (let k = 0; k < vs.length; k++) {
    for (let i = 0; i < us.length - 1; i++) {
      const below = isSolid(i, k - 1);
      if (below === isSolid(i, k)) continue;
      const v = vs[k];
      quad([[left[i], v, half], [left[i + 1], v, half], [right[i + 1], v, -half], [right[i], v, -half]], scale(up, below ? 1 : -1));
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
