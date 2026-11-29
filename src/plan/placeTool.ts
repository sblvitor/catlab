import type { Command } from "../model/commands";
import { openingRect, rectsOverlap, usableSpan, wallDirection, wallEnds, wallLength } from "../model/geometry";
import { freshIds, type OpeningId, type WallId, type ZoneId } from "../model/ids";
import { lookup, type Opening, type Project, type Wall, type WallRect, type WallSide, type Zone } from "../model/project";
import { insideSides } from "../model/room";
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

export type PlacementProblem = { kind: "no-room" } | { kind: "taller-than-wall" } | { kind: "overlaps-opening"; openingId: OpeningId };

export type Placement = { what: Placeable; wallId: WallId; side: WallSide; rect: WallRect; problem: PlacementProblem | null };

export function placement(project: Project, what: Placeable, hit: WallHit, typed: string): Placement {
  const wall = lookup(project.walls, hit.wallId);
  const preset = presets[what];
  const side: WallSide = hit.towardLeft >= 0 ? "left" : "right";
  const typedWidth = Number(typed);
  const width = Number.isInteger(typedWidth) && typedWidth > 0 ? mm(typedWidth) : preset.width;
  const span = usableSpan(project, wall, preset.cutsThrough ? "through" : side);
  const min = Math.ceil(span.start);
  const max = Math.floor(span.end - width);
  const offset = mm(Math.max(min, Math.min(Math.round((hit.along - width / 2) / 10) * 10, max)));
  const rect: WallRect = { offset, width, ...preset.vertical(wall) };
  const problem: PlacementProblem | null =
    max < min ? { kind: "no-room" } : rect.elevation + rect.height > wall.height ? { kind: "taller-than-wall" } : overlap(project, preset, wall.id, rect);
  return { what, wallId: wall.id, side, rect, problem };
}

function overlap(project: Project, preset: Preset, wallId: WallId, rect: WallRect): PlacementProblem | null {
  if (!preset.cutsThrough) return null;
  const other = Object.values(project.openings).find((o) => o.wallId === wallId && rectsOverlap(rect, openingRect(o)));
  return other === undefined ? null : { kind: "overlaps-opening", openingId: other.id };
}

export function placedItem(project: Project, placed: Placement): Opening | Extract<Zone, { kind: "wall" }> {
  const { wallId, side, rect } = placed;
  const [id] = freshIds<OpeningId>(project.openings, "o", 1);
  switch (placed.what) {
    case "door":
      return {
        id,
        wallId,
        kind: "door",
        rect: { offset: rect.offset, width: rect.width, height: rect.height },
        swing: { side: insideSides(project)[wallId], hinge: "start" },
      };
    case "window":
      return { id, wallId, kind: "window", rect };
    case "zone":
      return { kind: "wall", id: freshIds<ZoneId>(project.zones, "z", 1)[0], wallId, side, rect };
  }
}

export function placeCommand(project: Project, placed: Placement): Command | null {
  if (placed.problem !== null) return null;
  const item = placedItem(project, placed);
  return item.kind === "wall" ? { type: "addZone", zone: item } : { type: "addOpening", opening: item };
}
