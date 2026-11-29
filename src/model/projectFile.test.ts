import { describe, expect, it } from "vitest";
import { starterCatalog } from "./catalog";
import { parseProject, serializeProject } from "./projectFile";
import { sampleProject } from "./sample";

type Raw = any;

function parsed(mutate: (data: Raw) => void) {
  const data: Raw = JSON.parse(serializeProject(sampleProject));
  mutate(data);
  return parseProject(JSON.stringify(data), starterCatalog);
}

describe("project file", () => {
  it("parses what it serializes back to the same project", () => {
    expect(parseProject(serializeProject(sampleProject), starterCatalog)).toEqual({ ok: true, project: sampleProject });
  });

  it("keeps floor zones and drops unknown fields", () => {
    const result = parsed((d) => {
      d.zones.rug = { kind: "floor", id: "rug", polygon: [{ x: 0, y: 0 }, { x: 1000, y: 0 }, { x: 0, y: 1000 }] };
      d.walls.w1.colour = "red";
    });
    expect(result.ok && result.project.zones["rug" as never]).toEqual({
      kind: "floor",
      id: "rug",
      polygon: [{ x: 0, y: 0 }, { x: 1000, y: 0 }, { x: 0, y: 1000 }],
    });
    expect(result.ok && result.project.walls["w1" as never]).toEqual(sampleProject.walls["w1" as never]);
  });

  it("keeps a negative offset on a face, which starts before the corner on the outside", () => {
    const result = parsed((d) => {
      d.pieces.shelf.mount = { ...d.pieces.shelf.mount, side: "right", offset: -50 };
      d.zones.radiator.rect.offset = -75;
    });
    expect(result.ok && result.project.pieces["shelf" as never]).toMatchObject({ mount: { side: "right", offset: -50 } });
  });

  it("rejects text that is not JSON", () => {
    expect(parseProject("{ nope", starterCatalog)).toEqual({ ok: false, error: "o arquivo não é um JSON válido" });
  });

  it("rejects a number too large to be finite", () => {
    const text = serializeProject(sampleProject).replace('"offset": 1000', '"offset": 1e400');
    expect(parseProject(text, starterCatalog)).toEqual({ ok: false, error: "zones.radiator.rect.offset: deveria ser um número inteiro de mm" });
  });

  it.each<[string, (d: Raw) => void, string]>([
    ["a root that is not an object", (d) => (d.nodes = []), "nodes: deveria ser um objeto"],
    ["another version", (d) => (d.version = 2), "version: versão 2 não suportada, esperava 1"],
    ["a key that differs from the id", (d) => (d.walls.w1.id = "w9"), 'walls.w1.id: "w9" difere da chave w1'],
    ["a fractional coordinate", (d) => (d.nodes.n2.at.x = 4000.5), "nodes.n2.at.x: deveria ser um número inteiro de mm"],
    ["a missing coordinate", (d) => delete d.nodes.n2.at.y, "nodes.n2.at.y: deveria ser um número inteiro de mm"],
    ["a zero thickness", (d) => (d.walls.w2.thickness = 0), "walls.w2.thickness: deveria ser maior que zero"],
    ["a negative height", (d) => (d.walls.w2.height = -1), "walls.w2.height: deveria ser maior que zero"],
    ["a wall to a missing node", (d) => (d.walls.w2.a = "n9"), "walls.w2.a: canto n9 não existe"],
    ["a wall from a node to itself", (d) => (d.walls.w2.b = "n2"), "walls.w2: as duas pontas ligam o mesmo canto n2"],
    ["a zero-length wall", (d) => (d.nodes.n3.at = { x: 4000, y: 0 }), "walls.w2: parede de comprimento zero"],
    ["an opening on a missing wall", (d) => (d.openings.door.wallId = "w9"), "openings.door.wallId: parede w9 não existe"],
    ["an unknown opening kind", (d) => (d.openings.door.kind = "arch"), 'openings.door.kind: tipo desconhecido "arch"'],
    ["a door with a sill", (d) => (d.openings.door.rect.elevation = 0), "openings.door.rect.elevation: porta não tem peitoril"],
    ["a door without a swing", (d) => delete d.openings.door.swing, "openings.door.swing: deveria ser um objeto"],
    ["a door swinging to an unknown side", (d) => (d.openings.door.swing.side = "up"), 'openings.door.swing.side: lado desconhecido "up"'],
    ["a door with an unknown hinge", (d) => (d.openings.door.swing.hinge = "middle"), 'openings.door.swing.hinge: lado da dobradiça desconhecido "middle"'],
    ["a window without a sill", (d) => delete d.openings.window.rect.elevation, "openings.window.rect.elevation: deveria ser um número inteiro de mm"],
    ["a negative offset", (d) => (d.openings.window.rect.offset = -10), "openings.window.rect.offset: não pode ser negativo"],
    ["a zero width", (d) => (d.openings.door.rect.width = 0), "openings.door.rect.width: deveria ser maior que zero"],
    ["an unknown zone kind", (d) => (d.zones.radiator.kind = "ceiling"), 'zones.radiator.kind: tipo desconhecido "ceiling"'],
    ["an unknown side", (d) => (d.zones.radiator.side = "up"), 'zones.radiator.side: lado desconhecido "up"'],
    ["a wall zone on a missing wall", (d) => (d.zones.radiator.wallId = "w9"), "zones.radiator.wallId: parede w9 não existe"],
    ["a zone with zero height", (d) => (d.zones.radiator.rect.height = 0), "zones.radiator.rect.height: deveria ser maior que zero"],
    [
      "a floor zone with two points",
      (d) => (d.zones.rug = { kind: "floor", id: "rug", polygon: [{ x: 0, y: 0 }, { x: 1, y: 0 }] }),
      "zones.rug.polygon: precisa de pelo menos 3 pontos",
    ],
    ["a piece type not in the catalog", (d) => (d.pieces.shelf.typeId = "rede"), "pieces.shelf.typeId: peça rede não existe no catálogo"],
    ["a piece on a missing wall", (d) => (d.pieces.shelf.mount.wallId = "w9"), "pieces.shelf.mount.wallId: parede w9 não existe"],
    ["a piece on an unknown side", (d) => (d.pieces.shelf.mount.side = "top"), 'pieces.shelf.mount.side: lado desconhecido "top"'],
    ["a negative elevation", (d) => (d.pieces.shelf.mount.elevation = -5), "pieces.shelf.mount.elevation: não pode ser negativo"],
  ])("rejects %s", (_, mutate, error) => {
    expect(parsed(mutate)).toEqual({ ok: false, error });
  });
});
