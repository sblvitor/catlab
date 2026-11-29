import type { TreeItemData } from "@ui-sdk/react/tree";
import type { Catalog } from "../model/catalog";
import { wallLength } from "../model/geometry";
import { lookup, type Opening, type Piece, type Project, type Zone } from "../model/project";
import { selectionKey } from "./selection";

export const floorZonesKey = "floor-zones";

const openingNames: Record<Opening["kind"], string> = { door: "Porta", window: "Janela" };

export function openingLabel(opening: Opening): string {
  return `${openingNames[opening.kind]} ${opening.id}`;
}

export function zoneLabel(zone: Zone): string {
  return `${zone.kind === "wall" ? "Zona" : "Zona de piso"} ${zone.id}`;
}

export function pieceLabel(catalog: Catalog, piece: Piece): string {
  return `${lookup(catalog, piece.typeId).name} ${piece.id}`;
}

export function projectTree(project: Project, catalog: Catalog): TreeItemData[] {
  const zones = Object.values<Zone>(project.zones);
  const walls = Object.values(project.walls).map((wall): TreeItemData => {
    const children: TreeItemData[] = [
      ...Object.values(project.openings)
        .filter((o) => o.wallId === wall.id)
        .map((o) => ({ value: selectionKey({ kind: "opening", id: o.id }), label: openingLabel(o) })),
      ...zones
        .filter((z) => z.kind === "wall" && z.wallId === wall.id)
        .map((z) => ({ value: selectionKey({ kind: "zone", id: z.id }), label: zoneLabel(z) })),
      ...Object.values(project.pieces)
        .filter((p) => p.mount.wallId === wall.id)
        .map((p) => ({ value: selectionKey({ kind: "piece", id: p.id }), label: pieceLabel(catalog, p) })),
    ];
    const item = { value: selectionKey({ kind: "wall", id: wall.id }), label: `Parede ${wall.id} · ${Math.round(wallLength(project, wall))} mm` };
    return children.length === 0 ? item : { ...item, children };
  });
  const floor = zones
    .filter((z) => z.kind === "floor")
    .map((z) => ({ value: selectionKey({ kind: "zone", id: z.id }), label: zoneLabel(z) }));
  return floor.length === 0 ? walls : [...walls, { value: floorZonesKey, label: "Zonas de piso", children: floor }];
}
