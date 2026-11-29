import type { Catalog } from "../model/catalog";
import type { Command } from "../model/commands";
import { slideOnWall, usableSpan } from "../model/geometry";
import type { PieceId, PieceTypeId, WallId } from "../model/ids";
import { lookup, type Project } from "../model/project";
import { insideSides } from "../model/room";

const elevation = 1200;

export function addPieceCommand(project: Project, catalog: Catalog, typeId: PieceTypeId, wallId: WallId, pieceId: PieceId): Command {
  const wall = lookup(project.walls, wallId);
  const { size } = lookup(catalog, typeId);
  const side = insideSides(project)[wallId];
  const { start, end } = usableSpan(project, wall, side);
  const mount = { wallId, side, ...slideOnWall(project, wall, side, size, (start + end - size.width) / 2, elevation) };
  return { type: "placePiece", piece: { id: pieceId, typeId, mount } };
}
