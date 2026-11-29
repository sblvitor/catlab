import type { Catalog } from "../model/catalog";
import type { Command } from "../model/commands";
import { slideOnWall, wallDirection, wallEnds, wallFaceExtents } from "../model/geometry";
import type { PieceId, PieceTypeId, WallId } from "../model/ids";
import { lookup, type Project, type WallSide } from "../model/project";
import { roomCentres } from "../plan/drawing";

const elevation = 1200;

export function addPieceCommand(project: Project, catalog: Catalog, typeId: PieceTypeId, wallId: WallId, pieceId: PieceId): Command {
  const wall = lookup(project.walls, wallId);
  const { size } = lookup(catalog, typeId);
  const { a } = wallEnds(project, wall);
  const d = wallDirection(project, wall);
  const room = roomCentres(project).get(wall.a) ?? a;
  const side: WallSide = (room.y - a.y) * d.x - (room.x - a.x) * d.y >= 0 ? "left" : "right";
  const { start, end } = wallFaceExtents(project, wall)[side];
  const mount = { wallId, side, ...slideOnWall(project, wall, side, size, (start + end - size.width) / 2, elevation) };
  return { type: "placePiece", piece: { id: pieceId, typeId, mount } };
}
