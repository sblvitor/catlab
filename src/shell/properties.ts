import type { Catalog } from "../model/catalog";
import type { Command } from "../model/commands";
import { openingRect } from "../model/geometry";
import { lookup, type DoorHinge, type Opening, type Piece, type Project, type Wall, type WallSide, type Zone } from "../model/project";
import type { Mm } from "../model/units";
import type { Selection } from "./selection";
import { openingLabel, zoneLabel } from "./tree";

export type Option<V extends string = string> = { value: V; label: string };

type Field<T> =
  | {
      kind: "number";
      label: string;
      min?: number;
      max?: (item: T, project: Project) => number;
      get: (item: T) => Mm;
      command: (item: T, value: Mm) => Command;
    }
  | { kind: "choice"; label: string; options: readonly Option[]; get: (item: T) => string; command: (item: T, value: string) => Command };

export type BoundField =
  | { kind: "number"; label: string; min?: number; max?: number; value: Mm; command: (value: Mm) => Command }
  | { kind: "choice"; label: string; options: readonly Option[]; value: string; command: (value: string) => Command };

export type Inspection = { title: string; fields: BoundField[] };

const choice = <T, V extends string>(
  label: string,
  options: readonly Option<V>[],
  get: (item: T) => V,
  command: (item: T, value: V) => Command,
): Field<T> => ({ kind: "choice", label, options, get, command: (item, value) => command(item, value as V) });

const sides: readonly Option<WallSide>[] = [
  { value: "left", label: "Esquerdo" },
  { value: "right", label: "Direito" },
];

const hinges: readonly Option<DoorHinge>[] = [
  { value: "start", label: "Início" },
  { value: "end", label: "Fim" },
];

type Door = Extract<Opening, { kind: "door" }>;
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

const wallHeight = (project: Project, opening: Opening) => lookup(project.walls, opening.wallId).height;

const openingField = (label: string, key: RectKey, min: number, max?: (o: Opening, project: Project) => number): Field<Opening> => ({
  kind: "number",
  label,
  min,
  max,
  get: (o) => o.rect[key],
  command: (o, value) => ({ type: "updateOpening", opening: { ...o, rect: { ...o.rect, [key]: value } } as Opening }),
});

const openingFields: Field<Opening>[] = [
  openingField("Offset", "offset", 0),
  openingField("Largura", "width", 1),
  openingField("Altura", "height", 1, (o, project) => wallHeight(project, o) - openingRect(o).elevation),
];

const swing = (d: Door, change: Partial<Door["swing"]>): Command => ({ type: "updateOpening", opening: { ...d, swing: { ...d.swing, ...change } } });

const doorFields: Field<Door>[] = [
  ...openingFields,
  choice<Door, WallSide>("Abre para", sides, (d) => d.swing.side, (d, side) => swing(d, { side })),
  choice<Door, DoorHinge>("Dobradiça", hinges, (d) => d.swing.hinge, (d, hinge) => swing(d, { hinge })),
];

const windowFields: Field<Window>[] = [
  ...openingFields,
  {
    kind: "number",
    label: "Peitoril",
    min: 0,
    max: (w, project) => wallHeight(project, w) - w.rect.height,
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
  choice<WallZone, WallSide>("Lado", sides, (z) => z.side, (z, side) => ({ type: "updateZone", zone: { ...z, side } })),
  zoneRect("Offset", "offset"),
  zoneRect("Elevação", "elevation", 0),
  zoneRect("Largura", "width", 1),
  zoneRect("Altura", "height", 1),
];

const move = (p: Piece, change: Partial<Piece["mount"]>): Command => ({ type: "movePiece", pieceId: p.id, mount: { ...p.mount, ...change } });

const pieceFields: Field<Piece>[] = [
  choice<Piece, WallSide>("Lado", sides, (p) => p.mount.side, (p, side) => move(p, { side })),
  { kind: "number", label: "Offset", get: (p) => p.mount.offset, command: (p, offset) => move(p, { offset }) },
  { kind: "number", label: "Elevação", min: 0, get: (p) => p.mount.elevation, command: (p, elevation) => move(p, { elevation }) },
];

function bind<T>(fields: Field<T>[], item: T, project: Project): BoundField[] {
  return fields.map((f) =>
    f.kind === "number"
      ? {
          kind: "number",
          label: f.label,
          min: f.min,
          max: f.max && Math.max(f.min ?? -Infinity, f.max(item, project)),
          value: f.get(item),
          command: (value: Mm) => f.command(item, value),
        }
      : { kind: "choice", label: f.label, options: f.options, value: f.get(item), command: (value: string) => f.command(item, value) },
  );
}

export function inspect(project: Project, catalog: Catalog, selection: Selection): Inspection | null {
  switch (selection?.kind) {
    case undefined:
      return null;
    case "wall":
      return { title: `Parede ${selection.id}`, fields: bind(wallFields, project.walls[selection.id], project) };
    case "opening": {
      const opening = project.openings[selection.id];
      return { title: openingLabel(opening), fields: opening.kind === "window" ? bind(windowFields, opening, project) : bind(doorFields, opening, project) };
    }
    case "zone": {
      const zone = project.zones[selection.id];
      return { title: zoneLabel(zone), fields: zone.kind === "wall" ? bind(wallZoneFields, zone, project) : [] };
    }
    case "piece": {
      const piece = project.pieces[selection.id];
      return { title: `Peça ${piece.id} · ${lookup(catalog, piece.typeId).name}`, fields: bind(pieceFields, piece, project) };
    }
  }
}
