import type { NodeId, OpeningId, PieceId, PieceTypeId, WallId, ZoneId } from "./ids";
import type { Mm, Vec2 } from "./units";

export type Node = { id: NodeId; at: Vec2 };

export type Wall = { id: WallId; a: NodeId; b: NodeId; thickness: Mm; height: Mm };

export type WallSide = "left" | "right";

export type WallRect = { offset: Mm; elevation: Mm; width: Mm; height: Mm };

export type DoorHinge = "start" | "end";

export type DoorSwing = { side: WallSide; hinge: DoorHinge };

export type Opening =
  | { id: OpeningId; wallId: WallId; kind: "door"; rect: Omit<WallRect, "elevation"> & { elevation?: never }; swing: DoorSwing }
  | { id: OpeningId; wallId: WallId; kind: "window"; rect: WallRect };

export type Zone =
  | { kind: "floor"; id: ZoneId; polygon: Vec2[] }
  | { kind: "wall"; id: ZoneId; wallId: WallId; side: WallSide; rect: WallRect };

export type PieceType = {
  id: PieceTypeId;
  name: string;
  size: { width: Mm; height: Mm; depth: Mm };
};

export type Piece = {
  id: PieceId;
  typeId: PieceTypeId;
  mount: { wallId: WallId; side: WallSide; offset: Mm; elevation: Mm };
};

export type Project = {
  version: 1;
  nodes: Record<NodeId, Node>;
  walls: Record<WallId, Wall>;
  openings: Record<OpeningId, Opening>;
  zones: Record<ZoneId, Zone>;
  pieces: Record<PieceId, Piece>;
};

export function lookup<K extends string, T>(record: Record<K, T>, id: K): T {
  const value: T | undefined = record[id];
  if (value === undefined) throw new Error(`Unknown id ${id}`);
  return value;
}
