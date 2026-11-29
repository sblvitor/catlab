import type { Command } from "../model/commands";
import type { OpeningId, PieceId, WallId, ZoneId } from "../model/ids";
import type { Project } from "../model/project";

export type Selection =
  | { kind: "wall"; id: WallId }
  | { kind: "opening"; id: OpeningId }
  | { kind: "zone"; id: ZoneId }
  | { kind: "piece"; id: PieceId }
  | null;

type Kind = NonNullable<Selection>["kind"];

const records = (project: Project): Record<Kind, Record<string, unknown>> => ({
  wall: project.walls,
  opening: project.openings,
  zone: project.zones,
  piece: project.pieces,
});

export function liveSelection(project: Project, selection: Selection): Selection {
  if (selection === null || !Object.hasOwn(records(project)[selection.kind], selection.id)) return null;
  return selection;
}

export function selectionWall(project: Project, selection: Selection): WallId | null {
  switch (selection?.kind) {
    case undefined:
      return null;
    case "wall":
      return selection.id;
    case "opening":
      return project.openings[selection.id].wallId;
    case "zone": {
      const zone = project.zones[selection.id];
      return zone.kind === "wall" ? zone.wallId : null;
    }
    case "piece":
      return project.pieces[selection.id].mount.wallId;
  }
}

export function deleteCommand(selection: NonNullable<Selection>): Command {
  switch (selection.kind) {
    case "wall":
      return { type: "deleteWall", wallId: selection.id };
    case "opening":
      return { type: "deleteOpening", openingId: selection.id };
    case "zone":
      return { type: "deleteZone", zoneId: selection.id };
    case "piece":
      return { type: "deletePiece", pieceId: selection.id };
  }
}

export function selectionKey(selection: NonNullable<Selection>): string {
  return `${selection.kind}:${selection.id}`;
}

export function selectionFromKey(key: string | null): Selection {
  const colon = key?.indexOf(":") ?? -1;
  if (key === null || colon < 0) return null;
  const kind = key.slice(0, colon);
  const id = key.slice(colon + 1);
  switch (kind) {
    case "wall":
      return { kind, id: id as WallId };
    case "opening":
      return { kind, id: id as OpeningId };
    case "zone":
      return { kind, id: id as ZoneId };
    case "piece":
      return { kind, id: id as PieceId };
    default:
      return null;
  }
}
