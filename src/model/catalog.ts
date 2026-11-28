import { byId, pieceTypeId, type PieceTypeId } from "./ids";
import type { PieceType } from "./project";
import { mm } from "./units";

export type Catalog = Record<PieceTypeId, PieceType>;

export const prateleiraId = pieceTypeId("prateleira");
export const nichoId = pieceTypeId("nicho");
export const ponteId = pieceTypeId("ponte");

export const starterCatalog: Catalog = byId([
  { id: prateleiraId, name: "Prateleira", size: { width: mm(600), height: mm(30), depth: mm(250) } },
  { id: nichoId, name: "Nicho", size: { width: mm(400), height: mm(300), depth: mm(300) } },
  { id: ponteId, name: "Ponte", size: { width: mm(1000), height: mm(40), depth: mm(250) } },
]);
