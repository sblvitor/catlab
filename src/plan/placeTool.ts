import type { Command } from "../model/commands";
import { openingRect, rectsOverlap, wallDirection, wallEnds, wallFaceExtents, wallLength, type FaceExtent } from "../model/geometry";
import { freshIds, type NodeId, type OpeningId, type WallId, type ZoneId } from "../model/ids";
import { lookup, type Project, type Wall, type WallRect, type WallSide } from "../model/project";
import { mm, type Mm } from "../model/units";
import type { Point } from "./view";
import type { WallTool } from "./wallTool";

export type Placeable = "door" | "window" | "zone";

export type PlanTool = { kind: "wall"; wall: WallTool } | { kind: "place"; what: Placeable; typed: string };

export const wallIdle: PlanTool = { kind: "wall", wall: { mode: "idle" } };

type Preset = {
  label: string;
  width: Mm;
  vertical: (wall: Wall) => { elevation: Mm; height: Mm };
  cutsThrough: boolean;
};

export const presets: Record<Placeable, Preset> = {
  door: { label: "Porta", width: mm(800), vertical: () => ({ elevation: mm(0), height: mm(2100) }), cutsThrough: true },
  window: { label: "Janela", width: mm(1200), vertical: () => ({ elevation: mm(1000), height: mm(1200) }), cutsThrough: true },
  zone: { label: "Zona impedida", width: mm(600), vertical: (wall) => ({ elevation: mm(0), height: wall.height }), cutsThrough: false },
};

export type WallHit = { wallId: WallId; along: number; towardLeft: number };

export function wallAt(project: Pick<Project, "nodes" | "walls">, point: Point, tolerance: number): WallHit | null {
  let nearest: WallHit | null = null;
  let best = Infinity;
  for (const wall of Object.values(project.walls)) {
    const { a } = wallEnds(project, wall);
    const d = wallDirection(project, wall);
    const along = (point.x - a.x) * d.x + (point.y - a.y) * d.y;
    const towardLeft = (point.y - a.y) * d.x - (point.x - a.x) * d.y;
    if (along < 0 || along > wallLength(project, wall)) continue;
    const distance = Math.max(Math.abs(towardLeft) - wall.thickness / 2, 0);
    if (distance > tolerance || distance >= best) continue;
    nearest = { wallId: wall.id, along, towardLeft };
    best = distance;
  }
  return nearest;
}

export type PlacementProblem = { kind: "no-room" } | { kind: "overlaps-opening"; openingId: OpeningId };

export type Placement = { what: Placeable; wallId: WallId; side: WallSide; rect: WallRect; problem: PlacementProblem | null };

export function placement(project: Project, what: Placeable, hit: WallHit, typed: string): Placement {
  const wall = lookup(project.walls, hit.wallId);
  const preset = presets[what];
  const side: WallSide = hit.towardLeft >= 0 ? "left" : "right";
  const typedWidth = Number(typed);
  const width = Number.isInteger(typedWidth) && typedWidth > 0 ? mm(typedWidth) : preset.width;
  const faces = wallFaceExtents(project, wall);
  const span = clearOfJunctions(
    project,
    wall,
    preset.cutsThrough
      ? { start: Math.max(faces.left.start, faces.right.start), end: Math.min(faces.left.end, faces.right.end) }
      : faces[side],
  );
  const min = Math.ceil(span.start);
  const max = Math.floor(span.end - width);
  const offset = mm(Math.max(min, Math.min(Math.round((hit.along - width / 2) / 10) * 10, max)));
  const rect: WallRect = { offset, width, ...preset.vertical(wall) };
  return { what, wallId: wall.id, side, rect, problem: max < min ? { kind: "no-room" } : overlap(project, preset, wall.id, rect) };
}

function clearOfJunctions(project: Pick<Project, "nodes" | "walls">, wall: Wall, span: FaceExtent): FaceExtent {
  const inset = (node: NodeId) => {
    const others = Object.values(project.walls).filter((w) => w !== wall && (w.a === node || w.b === node));
    return others.length < 2 ? null : Math.max(...others.map((w) => w.thickness)) / 2;
  };
  const atA = inset(wall.a);
  const atB = inset(wall.b);
  return {
    start: atA === null ? span.start : Math.max(span.start, atA),
    end: atB === null ? span.end : Math.min(span.end, wallLength(project, wall) - atB),
  };
}

function overlap(project: Project, preset: Preset, wallId: WallId, rect: WallRect): PlacementProblem | null {
  if (!preset.cutsThrough) return null;
  const other = Object.values(project.openings).find((o) => o.wallId === wallId && rectsOverlap(rect, openingRect(o)));
  return other === undefined ? null : { kind: "overlaps-opening", openingId: other.id };
}

export function placeCommand(project: Project, placed: Placement): Command | null {
  if (placed.problem !== null) return null;
  const { wallId, side, rect } = placed;
  const [openingId] = freshIds<OpeningId>(project.openings, "o", 1);
  switch (placed.what) {
    case "door":
      return { type: "addOpening", opening: { id: openingId, wallId, kind: "door", rect: { offset: rect.offset, width: rect.width, height: rect.height } } };
    case "window":
      return { type: "addOpening", opening: { id: openingId, wallId, kind: "window", rect } };
    case "zone": {
      const [id] = freshIds<ZoneId>(project.zones, "z", 1);
      return { type: "addZone", zone: { kind: "wall", id, wallId, side, rect } };
    }
  }
}
