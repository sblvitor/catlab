type Id<B extends string> = string & { readonly __brand: B };

export type NodeId = Id<"NodeId">;
export type WallId = Id<"WallId">;
export type OpeningId = Id<"OpeningId">;
export type ZoneId = Id<"ZoneId">;
export type PieceId = Id<"PieceId">;
export type PieceTypeId = Id<"PieceTypeId">;

export const nodeId = (s: string) => s as NodeId;
export const wallId = (s: string) => s as WallId;
export const openingId = (s: string) => s as OpeningId;
export const zoneId = (s: string) => s as ZoneId;
export const pieceId = (s: string) => s as PieceId;
export const pieceTypeId = (s: string) => s as PieceTypeId;

export function byId<K extends string, T extends { id: K }>(items: T[]): Record<K, T> {
  return Object.fromEntries(items.map((item) => [item.id, item])) as Record<K, T>;
}

export function freshIds<K extends string>(taken: Record<K, unknown>, prefix: string, count: number): K[] {
  const ids: K[] = [];
  for (let k = 1; ids.length < count; k++) {
    const id = `${prefix}${k}` as K;
    if (!Object.hasOwn(taken, id)) ids.push(id);
  }
  return ids;
}
