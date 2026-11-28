import type { Catalog } from "../model/catalog";
import type { PieceId } from "../model/ids";
import { checkPlacement, type PlacementIssue } from "../model/placement";
import { lookup, type Opening, type Piece, type Project } from "../model/project";

export type Warning = { pieceId: PieceId; text: string };

const openingNames: Record<Opening["kind"], string> = { door: "porta", window: "janela" };

export function placementWarnings(project: Project, catalog: Catalog): Warning[] {
  const name = (piece: Piece) => lookup(catalog, piece.typeId).name;
  const problem = (issue: PlacementIssue): string => {
    switch (issue.kind) {
      case "outside-wall":
        return "sai da parede";
      case "overlaps-opening":
        return `sobrepõe a ${openingNames[lookup(project.openings, issue.openingId).kind]}`;
      case "overlaps-zone":
        return "sobrepõe uma zona impedida";
      case "overlaps-piece":
        return `sobrepõe a peça ${name(lookup(project.pieces, issue.pieceId))}`;
    }
  };
  return Object.values(project.pieces).flatMap((piece) =>
    checkPlacement(project, catalog, piece).map((issue) => ({ pieceId: piece.id, text: `${name(piece)} ${problem(issue)}` })),
  );
}
