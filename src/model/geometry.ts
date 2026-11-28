import type { Opening, Piece, PieceType, Project, Wall, WallRect } from "./project";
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

export function rectFitsWall(project: Project, wall: Wall, rect: WallRect): boolean {
  return (
    rect.offset >= 0 &&
    rect.elevation >= 0 &&
    rect.offset + rect.width <= wallLength(project, wall) &&
    rect.elevation + rect.height <= wall.height
  );
}

export function slideOnWall(
  project: Pick<Project, "nodes">,
  wall: Wall,
  size: { width: Mm; height: Mm },
  offset: number,
  elevation: number,
): { offset: Mm; elevation: Mm } {
  const fit = (value: number, max: number) => mm(Math.max(0, Math.min(Math.round(value / 10) * 10, Math.floor(max))));
  return {
    offset: fit(offset, wallLength(project, wall) - size.width),
    elevation: fit(elevation, wall.height - size.height),
  };
}
