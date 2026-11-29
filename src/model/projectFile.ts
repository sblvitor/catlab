import type { Catalog } from "./catalog";
import type { NodeId, OpeningId, PieceId, PieceTypeId, WallId, ZoneId } from "./ids";
import type { DoorHinge, DoorSwing, Node, Opening, Piece, Project, Wall, WallRect, WallSide, Zone } from "./project";
import type { Mm, Vec2 } from "./units";

export type ParseResult = { ok: true; project: Project } | { ok: false; error: string };

export function serializeProject(project: Project): string {
  return `${JSON.stringify(project, null, 2)}\n`;
}

export function parseProject(text: string, catalog: Catalog): ParseResult {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return { ok: false, error: "o arquivo não é um JSON válido" };
  }
  try {
    return { ok: true, project: project(data, catalog) };
  } catch (error) {
    if (error instanceof Invalid) return { ok: false, error: error.message };
    throw error;
  }
}

class Invalid extends Error {}

function fail(path: string, message: string): never {
  throw new Invalid(path === "" ? message : `${path}: ${message}`);
}

const join = (path: string, key: string) => (path === "" ? key : `${path}.${key}`);

function object(value: unknown, path: string): Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) fail(path, "deveria ser um objeto");
  return value as Record<string, unknown>;
}

function field(parent: Record<string, unknown>, path: string, key: string): [unknown, string] {
  return [parent[key], join(path, key)];
}

function string(value: unknown, path: string): string {
  if (typeof value !== "string") fail(path, "deveria ser um texto");
  return value;
}

function integer(value: unknown, path: string): Mm {
  if (typeof value !== "number" || !Number.isInteger(value)) fail(path, "deveria ser um número inteiro de mm");
  return value as Mm;
}

function positive(value: unknown, path: string): Mm {
  const n = integer(value, path);
  if (n <= 0) fail(path, "deveria ser maior que zero");
  return n;
}

function nonNegative(value: unknown, path: string): Mm {
  const n = integer(value, path);
  if (n < 0) fail(path, "não pode ser negativo");
  return n;
}

function oneOf<T extends string>(value: unknown, path: string, options: readonly T[], what: string): T {
  if (!options.includes(value as T)) fail(path, `${what} desconhecido ${JSON.stringify(value)}`);
  return value as T;
}

function record<K extends string, T extends { id: K }>(
  value: unknown,
  path: string,
  item: (value: Record<string, unknown>, path: string) => T,
): Record<K, T> {
  const entries = Object.entries(object(value, path)).map(([key, raw]) => {
    const itemPath = join(path, key);
    const parsed = item(object(raw, itemPath), itemPath);
    if (parsed.id !== key) fail(join(itemPath, "id"), `${JSON.stringify(parsed.id)} difere da chave ${key}`);
    return [key, parsed];
  });
  return Object.fromEntries(entries) as Record<K, T>;
}

function vec2(value: unknown, path: string): Vec2 {
  const v = object(value, path);
  return { x: integer(...field(v, path, "x")), y: integer(...field(v, path, "y")) };
}

const faceOffset = integer;

function rect(value: unknown, path: string, offset: (value: unknown, path: string) => Mm): WallRect {
  const r = object(value, path);
  return {
    offset: offset(...field(r, path, "offset")),
    elevation: nonNegative(...field(r, path, "elevation")),
    width: positive(...field(r, path, "width")),
    height: positive(...field(r, path, "height")),
  };
}

const sides: readonly WallSide[] = ["left", "right"];

const hinges: readonly DoorHinge[] = ["start", "end"];

function swing(value: unknown, path: string): DoorSwing {
  const s = object(value, path);
  return { side: oneOf(...field(s, path, "side"), sides, "lado"), hinge: oneOf(...field(s, path, "hinge"), hinges, "lado da dobradiça") };
}

function project(data: unknown, catalog: Catalog): Project {
  const root = object(data, "");
  if (root.version !== 1) fail("version", `versão ${JSON.stringify(root.version)} não suportada, esperava 1`);

  const nodes = record<NodeId, Node>(root.nodes, "nodes", (n, path) => ({
    id: string(...field(n, path, "id")) as NodeId,
    at: vec2(...field(n, path, "at")),
  }));

  const wallRef = (value: unknown, path: string): WallId => {
    const id = string(value, path) as WallId;
    if (!Object.hasOwn(walls, id)) fail(path, `parede ${id} não existe`);
    return id;
  };

  const walls = record<WallId, Wall>(root.walls, "walls", (w, path) => {
    const end = (key: "a" | "b") => {
      const [value, endPath] = field(w, path, key);
      const id = string(value, endPath) as NodeId;
      if (!Object.hasOwn(nodes, id)) fail(endPath, `canto ${id} não existe`);
      return id;
    };
    const a = end("a");
    const b = end("b");
    if (a === b) fail(path, `as duas pontas ligam o mesmo canto ${a}`);
    if (nodes[a].at.x === nodes[b].at.x && nodes[a].at.y === nodes[b].at.y) fail(path, "parede de comprimento zero");
    return {
      id: string(...field(w, path, "id")) as WallId,
      a,
      b,
      thickness: positive(...field(w, path, "thickness")),
      height: positive(...field(w, path, "height")),
    };
  });

  const openings = record<OpeningId, Opening>(root.openings, "openings", (o, path) => {
    const id = string(...field(o, path, "id")) as OpeningId;
    const wallId = wallRef(...field(o, path, "wallId"));
    const [rawRect, rectPath] = field(o, path, "rect");
    switch (oneOf(...field(o, path, "kind"), ["door", "window"] as const, "tipo")) {
      case "door": {
        const r = object(rawRect, rectPath);
        if (Object.hasOwn(r, "elevation")) fail(join(rectPath, "elevation"), "porta não tem peitoril");
        return {
          id,
          wallId,
          kind: "door",
          rect: {
            offset: nonNegative(...field(r, rectPath, "offset")),
            width: positive(...field(r, rectPath, "width")),
            height: positive(...field(r, rectPath, "height")),
          },
          swing: swing(...field(o, path, "swing")),
        };
      }
      case "window":
        return { id, wallId, kind: "window", rect: rect(rawRect, rectPath, nonNegative) };
    }
  });

  const zones = record<ZoneId, Zone>(root.zones, "zones", (z, path) => {
    const id = string(...field(z, path, "id")) as ZoneId;
    switch (oneOf(...field(z, path, "kind"), ["floor", "wall"] as const, "tipo")) {
      case "floor": {
        const [rawPolygon, polygonPath] = field(z, path, "polygon");
        if (!Array.isArray(rawPolygon)) fail(polygonPath, "deveria ser uma lista de pontos");
        if (rawPolygon.length < 3) fail(polygonPath, "precisa de pelo menos 3 pontos");
        return { kind: "floor", id, polygon: rawPolygon.map((p, i) => vec2(p, join(polygonPath, String(i)))) };
      }
      case "wall":
        return {
          kind: "wall",
          id,
          wallId: wallRef(...field(z, path, "wallId")),
          side: oneOf(...field(z, path, "side"), sides, "lado"),
          rect: rect(...field(z, path, "rect"), faceOffset),
        };
    }
  });

  const pieces = record<PieceId, Piece>(root.pieces, "pieces", (p, path) => {
    const [rawType, typePath] = field(p, path, "typeId");
    const typeId = string(rawType, typePath) as PieceTypeId;
    if (!Object.hasOwn(catalog, typeId)) fail(typePath, `peça ${typeId} não existe no catálogo`);
    const [rawMount, mountPath] = field(p, path, "mount");
    const m = object(rawMount, mountPath);
    return {
      id: string(...field(p, path, "id")) as PieceId,
      typeId,
      mount: {
        wallId: wallRef(...field(m, mountPath, "wallId")),
        side: oneOf(...field(m, mountPath, "side"), sides, "lado"),
        offset: faceOffset(...field(m, mountPath, "offset")),
        elevation: nonNegative(...field(m, mountPath, "elevation")),
      },
    };
  });

  return { version: 1, nodes, walls, openings, zones, pieces };
}
