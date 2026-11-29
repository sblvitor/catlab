import type { NodeId } from "./ids";
import type { Opening, Piece, PieceType, Project, Wall, WallRect, WallSide } from "./project";
import { lookup } from "./project";
import { mm, type Mm, type Vec2 } from "./units";

export function wallEnds(project: Pick<Project, "nodes">, wall: Wall): { a: Vec2; b: Vec2 } {
  return { a: lookup(project.nodes, wall.a).at, b: lookup(project.nodes, wall.b).at };
}

export function wallLength(project: Pick<Project, "nodes">, wall: Wall): number {
  const { a, b } = wallEnds(project, wall);
  return Math.hypot(b.x - a.x, b.y - a.y);
}

export function wallDirection(project: Pick<Project, "nodes">, wall: Wall): { x: number; y: number } {
  const { a, b } = wallEnds(project, wall);
  const length = Math.hypot(b.x - a.x, b.y - a.y);
  return { x: (b.x - a.x) / length, y: (b.y - a.y) / length };
}

export function openingRect(opening: Opening): WallRect {
  switch (opening.kind) {
    case "door":
      return { ...opening.rect, elevation: mm(0) };
    case "window":
      return opening.rect;
  }
}

export function pieceRect(piece: Piece, type: PieceType): WallRect {
  const { offset, elevation } = piece.mount;
  return { offset, elevation, width: type.size.width, height: type.size.height };
}

export function rectsOverlap(a: WallRect, b: WallRect): boolean {
  return (
    a.offset < b.offset + b.width &&
    b.offset < a.offset + a.width &&
    a.elevation < b.elevation + b.height &&
    b.elevation < a.elevation + a.height
  );
}

export function rectFitsWall(project: Pick<Project, "nodes" | "walls">, wall: Wall, side: WallSide, rect: WallRect): boolean {
  const { start, end } = usableSpan(project, wall, side);
  return (
    rect.offset >= start &&
    rect.elevation >= 0 &&
    rect.offset + rect.width <= end &&
    rect.elevation + rect.height <= wall.height
  );
}

export function slideOnWall(
  project: Pick<Project, "nodes" | "walls">,
  wall: Wall,
  side: WallSide,
  size: { width: Mm; height: Mm },
  offset: number,
  elevation: number,
): { offset: Mm; elevation: Mm } {
  const { start, end } = usableSpan(project, wall, side);
  const fit = (value: number, min: number, max: number) =>
    mm(Math.max(Math.ceil(min), Math.min(Math.round(value / 10) * 10, Math.floor(max))));
  return {
    offset: fit(offset, start, end - size.width),
    elevation: fit(elevation, 0, wall.height - size.height),
  };
}

export function sideSign(side: WallSide): 1 | -1 {
  return side === "left" ? 1 : -1;
}

export function oppositeSide(side: WallSide): WallSide {
  return side === "left" ? "right" : "left";
}

export type FaceExtent = { start: number; end: number };

export function wallFaceExtents(project: Pick<Project, "nodes" | "walls">, wall: Wall): Record<WallSide, FaceExtent> {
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

export type SpanAcross = WallSide | "through";

export function usableSpan(project: Pick<Project, "nodes" | "walls">, wall: Wall, across: SpanAcross): FaceExtent {
  const faces = wallFaceExtents(project, wall);
  const face =
    across === "through"
      ? { start: Math.max(faces.left.start, faces.right.start), end: Math.min(faces.left.end, faces.right.end) }
      : faces[across];
  const atA = junctionInset(project, wall, wall.a);
  const atB = junctionInset(project, wall, wall.b);
  return {
    start: atA === null ? face.start : Math.max(face.start, atA),
    end: atB === null ? face.end : Math.min(face.end, wallLength(project, wall) - atB),
  };
}

function junctionInset(project: Pick<Project, "walls">, wall: Wall, node: NodeId): number | null {
  const others = Object.values(project.walls).filter((w) => w !== wall && (w.a === node || w.b === node));
  return others.length < 2 ? null : Math.max(...others.map((w) => w.thickness)) / 2;
}

const minMiterSine = Math.sin((15 * Math.PI) / 180);

function miterSetback(project: Pick<Project, "nodes" | "walls">, wall: Wall, node: NodeId, faceOffset: number): number {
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

function cornerPartner(project: Pick<Project, "nodes" | "walls">, wall: Wall, node: NodeId): Wall | undefined {
  const walls = Object.values(project.walls).filter((x) => x.a === node || x.b === node);
  if (walls.length !== 2) return undefined;
  return walls[0] === wall ? walls[1] : walls[0];
}

function awayFrom(project: Pick<Project, "nodes">, wall: Wall, node: NodeId): { x: number; y: number } {
  const d = wallDirection(project, wall);
  return wall.a === node ? d : { x: -d.x, y: -d.y };
}
