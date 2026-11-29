import type { Catalog } from "../model/catalog";
import type { OpeningId, PieceId } from "../model/ids";
import { checkOpening, checkPlacement, type OpeningIssue, type PlacementIssue } from "../model/placement";
import { lookup, type Opening, type Piece, type Project } from "../model/project";
import { openingLabel } from "../shell/tree";

export type Warning = { item: { kind: "piece"; id: PieceId } | { kind: "opening"; id: OpeningId }; text: string };

const openingNames: Record<Opening["kind"], string> = { door: "porta", window: "janela" };

export function placementWarnings(project: Project, catalog: Catalog): Warning[] {
  const name = (piece: Piece) => lookup(catalog, piece.typeId).name;
  const pieceProblem = (issue: PlacementIssue): string => {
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
  const openingProblem = (issue: OpeningIssue): string => {
    switch (issue.kind) {
      case "outside-span":
        return "sai da parede";
      case "taller-than-wall":
        return "é mais alta que a parede";
      case "overlaps-opening": {
        const other = lookup(project.openings, issue.openingId);
        return `sobrepõe a ${openingNames[other.kind]} ${other.id}`;
      }
    }
  };
  return [
    ...Object.values(project.pieces).flatMap((piece) =>
      checkPlacement(project, catalog, piece).map((issue): Warning => ({ item: { kind: "piece", id: piece.id }, text: `${name(piece)} ${pieceProblem(issue)}` })),
    ),
    ...Object.values(project.openings).flatMap((opening) =>
      checkOpening(project, opening).map((issue): Warning => ({
        item: { kind: "opening", id: opening.id },
        text: `${openingLabel(opening)} ${openingProblem(issue)}`,
      })),
    ),
  ];
}
