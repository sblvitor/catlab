import type { Catalog } from "../model/catalog";
import type { Command } from "../model/commands";
import { lookup, type Opening, type Piece, type Project, type Wall, type WallSide, type Zone } from "../model/project";
import type { Mm } from "../model/units";
import type { Selection } from "./selection";
import { openingLabel, zoneLabel } from "./tree";

type Field<T> =
  | { kind: "number"; label: string; min?: number; get: (item: T) => Mm; command: (item: T, value: Mm) => Command }
  | { kind: "side"; label: string; get: (item: T) => WallSide; command: (item: T, value: WallSide) => Command };

export type BoundField =
  | { kind: "number"; label: string; min?: number; value: Mm; command: (value: Mm) => Command }
  | { kind: "side"; label: string; value: WallSide; command: (value: WallSide) => Command };

export type Inspection = { title: string; fields: BoundField[] };

type Window = Extract<Opening, { kind: "window" }>;
type WallZone = Extract<Zone, { kind: "wall" }>;
type RectKey = "offset" | "width" | "height";

const wallFields: Field<Wall>[] = [
  {
    kind: "number",
    label: "Espessura",
    min: 1,
    get: (w) => w.thickness,
    command: (w, thickness) => ({ type: "resizeWall", wallId: w.id, thickness, height: w.height }),
  },
  {
    kind: "number",
    label: "Altura",
    min: 1,
    get: (w) => w.height,
    command: (w, height) => ({ type: "resizeWall", wallId: w.id, thickness: w.thickness, height }),
  },
];

const openingRect = (label: string, key: RectKey, min: number): Field<Opening> => ({
  kind: "number",
  label,
  min,
  get: (o) => o.rect[key],
  command: (o, value) => ({ type: "updateOpening", opening: { ...o, rect: { ...o.rect, [key]: value } } as Opening }),
});

const doorFields: Field<Opening>[] = [openingRect("Offset", "offset", 0), openingRect("Largura", "width", 1), openingRect("Altura", "height", 1)];

const windowFields: Field<Window>[] = [
  ...doorFields,
  {
    kind: "number",
    label: "Peitoril",
    min: 0,
    get: (w) => w.rect.elevation,
    command: (w, elevation) => ({ type: "updateOpening", opening: { ...w, rect: { ...w.rect, elevation } } }),
  },
];

const zoneRect = (label: string, key: RectKey | "elevation", min?: number): Field<WallZone> => ({
  kind: "number",
  label,
  min,
  get: (z) => z.rect[key],
  command: (z, value) => ({ type: "updateZone", zone: { ...z, rect: { ...z.rect, [key]: value } } }),
});

const wallZoneFields: Field<WallZone>[] = [
  { kind: "side", label: "Lado", get: (z) => z.side, command: (z, side) => ({ type: "updateZone", zone: { ...z, side } }) },
  zoneRect("Offset", "offset"),
  zoneRect("Elevação", "elevation", 0),
  zoneRect("Largura", "width", 1),
  zoneRect("Altura", "height", 1),
];

const move = (p: Piece, change: Partial<Piece["mount"]>): Command => ({ type: "movePiece", pieceId: p.id, mount: { ...p.mount, ...change } });

const pieceFields: Field<Piece>[] = [
  { kind: "side", label: "Lado", get: (p) => p.mount.side, command: (p, side) => move(p, { side }) },
  { kind: "number", label: "Offset", get: (p) => p.mount.offset, command: (p, offset) => move(p, { offset }) },
  { kind: "number", label: "Elevação", min: 0, get: (p) => p.mount.elevation, command: (p, elevation) => move(p, { elevation }) },
];

function bind<T>(fields: Field<T>[], item: T): BoundField[] {
  return fields.map((f) =>
    f.kind === "number"
      ? { kind: "number", label: f.label, min: f.min, value: f.get(item), command: (value: Mm) => f.command(item, value) }
      : { kind: "side", label: f.label, value: f.get(item), command: (value: WallSide) => f.command(item, value) },
  );
}

export function inspect(project: Project, catalog: Catalog, selection: Selection): Inspection | null {
  switch (selection?.kind) {
    case undefined:
      return null;
    case "wall":
      return { title: `Parede ${selection.id}`, fields: bind(wallFields, project.walls[selection.id]) };
    case "opening": {
      const opening = project.openings[selection.id];
      return { title: openingLabel(opening), fields: opening.kind === "window" ? bind(windowFields, opening) : bind(doorFields, opening) };
    }
    case "zone": {
      const zone = project.zones[selection.id];
      return { title: zoneLabel(zone), fields: zone.kind === "wall" ? bind(wallZoneFields, zone) : [] };
    }
    case "piece": {
      const piece = project.pieces[selection.id];
      return { title: `Peça ${piece.id} · ${lookup(catalog, piece.typeId).name}`, fields: bind(pieceFields, piece) };
    }
  }
}
