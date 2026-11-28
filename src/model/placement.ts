import type { Catalog } from "./catalog";
import { openingRect, pieceRect, rectFitsWall, rectsOverlap } from "./geometry";
import type { OpeningId, PieceId, ZoneId } from "./ids";
import { lookup, type Piece, type Project } from "./project";

export type PlacementIssue =
  | { kind: "outside-wall" }
  | { kind: "overlaps-opening"; openingId: OpeningId }
  | { kind: "overlaps-zone"; zoneId: ZoneId }
  | { kind: "overlaps-piece"; pieceId: PieceId };

export function checkPlacement(project: Project, catalog: Catalog, piece: Piece): PlacementIssue[] {
  const { wallId, side } = piece.mount;
  const wall = lookup(project.walls, wallId);
  const rect = pieceRect(piece, lookup(catalog, piece.typeId));
  const issues: PlacementIssue[] = [];

  if (!rectFitsWall(project, wall, side, rect)) issues.push({ kind: "outside-wall" });

  for (const opening of Object.values(project.openings)) {
    if (opening.wallId === wallId && rectsOverlap(rect, openingRect(opening))) {
      issues.push({ kind: "overlaps-opening", openingId: opening.id });
    }
  }

  for (const zone of Object.values(project.zones)) {
    if (zone.kind === "wall" && zone.wallId === wallId && zone.side === side && rectsOverlap(rect, zone.rect)) {
      issues.push({ kind: "overlaps-zone", zoneId: zone.id });
    }
  }

  for (const other of Object.values(project.pieces)) {
    if (
      other.id !== piece.id &&
      other.mount.wallId === wallId &&
      other.mount.side === side &&
      rectsOverlap(rect, pieceRect(other, lookup(catalog, other.typeId)))
    ) {
      issues.push({ kind: "overlaps-piece", pieceId: other.id });
    }
  }

  return issues;
}
