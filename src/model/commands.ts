import type { NodeId, OpeningId, PieceId, WallId, ZoneId } from "./ids";
import { lookup, type Opening, type Piece, type Project, type Zone } from "./project";
import type { Mm, Vec2 } from "./units";

export type WallEnd = { node: NodeId } | { at: Vec2; nodeId: NodeId };

export type Command =
  | { type: "addWall"; wallId: WallId; from: WallEnd; to: WallEnd; thickness: Mm; height: Mm }
  | { type: "moveNode"; nodeId: NodeId; to: Vec2 }
  | { type: "addOpening"; opening: Opening }
  | { type: "addZone"; zone: Zone }
  | { type: "placePiece"; piece: Piece }
  | { type: "movePiece"; pieceId: PieceId; mount: Piece["mount"] }
  | { type: "deleteWall"; wallId: WallId }
  | { type: "deleteOpening"; openingId: OpeningId }
  | { type: "deleteZone"; zoneId: ZoneId }
  | { type: "deletePiece"; pieceId: PieceId };

export function apply(project: Project, command: Command): Project {
  switch (command.type) {
    case "addWall": {
      const { wallId, from, to, thickness, height } = command;
      let nodes = project.nodes;
      const resolve = (end: WallEnd) => {
        if ("node" in end) return lookup(nodes, end.node);
        nodes = insert(nodes, { id: end.nodeId, at: end.at });
        return nodes[end.nodeId];
      };
      const a = resolve(from);
      const b = resolve(to);
      if (samePoint(a.at, b.at)) throw new Error(`Wall ${wallId} has zero length`);
      return { ...project, nodes, walls: insert(project.walls, { id: wallId, a: a.id, b: b.id, thickness, height }) };
    }
    case "moveNode": {
      const { nodeId, to } = command;
      if (samePoint(lookup(project.nodes, nodeId).at, to)) return project;
      for (const wall of Object.values(project.walls)) {
        const other = wall.a === nodeId ? wall.b : wall.b === nodeId ? wall.a : undefined;
        if (other !== undefined && samePoint(lookup(project.nodes, other).at, to)) {
          throw new Error(`Moving node ${nodeId} gives wall ${wall.id} zero length`);
        }
      }
      return { ...project, nodes: { ...project.nodes, [nodeId]: { id: nodeId, at: to } } };
    }
    case "addOpening":
      lookup(project.walls, command.opening.wallId);
      return { ...project, openings: insert(project.openings, command.opening) };
    case "addZone":
      if (command.zone.kind === "wall") lookup(project.walls, command.zone.wallId);
      return { ...project, zones: insert(project.zones, command.zone) };
    case "placePiece":
      lookup(project.walls, command.piece.mount.wallId);
      return { ...project, pieces: insert(project.pieces, command.piece) };
    case "movePiece": {
      const { pieceId, mount } = command;
      const piece = lookup(project.pieces, pieceId);
      lookup(project.walls, mount.wallId);
      const old = piece.mount;
      if (
        old.wallId === mount.wallId &&
        old.side === mount.side &&
        old.offset === mount.offset &&
        old.elevation === mount.elevation
      ) {
        return project;
      }
      return { ...project, pieces: { ...project.pieces, [pieceId]: { ...piece, mount } } };
    }
    case "deleteWall": {
      const { wallId } = command;
      const walls = remove(project.walls, wallId);
      const used = new Set(Object.values(walls).flatMap((w) => [w.a, w.b]));
      return {
        ...project,
        nodes: filter(project.nodes, (n) => used.has(n.id)),
        walls,
        openings: filter(project.openings, (o) => o.wallId !== wallId),
        zones: filter(project.zones, (z) => z.kind !== "wall" || z.wallId !== wallId),
        pieces: filter(project.pieces, (p) => p.mount.wallId !== wallId),
      };
    }
    case "deleteOpening":
      return { ...project, openings: remove(project.openings, command.openingId) };
    case "deleteZone":
      return { ...project, zones: remove(project.zones, command.zoneId) };
    case "deletePiece":
      return { ...project, pieces: remove(project.pieces, command.pieceId) };
  }
}

function samePoint(a: Vec2, b: Vec2): boolean {
  return a.x === b.x && a.y === b.y;
}

function insert<K extends string, T extends { id: K }>(record: Record<K, T>, item: T): Record<K, T> {
  if (Object.hasOwn(record, item.id)) throw new Error(`Id ${item.id} is already taken`);
  return { ...record, [item.id]: item };
}

function remove<K extends string, T extends { id: K }>(record: Record<K, T>, id: K): Record<K, T> {
  lookup(record, id);
  return filter(record, (item) => item.id !== id);
}

function filter<K extends string, T>(record: Record<K, T>, keep: (item: T) => boolean): Record<K, T> {
  return Object.fromEntries(Object.entries<T>(record).filter(([, item]) => keep(item))) as Record<K, T>;
}
