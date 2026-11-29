import { describe, expect, it } from "vitest";
import { starterCatalog } from "../model/catalog";
import { apply, type Command } from "../model/commands";
import { openingId, pieceId, wallId } from "../model/ids";
import type { Opening, Project } from "../model/project";
import { sampleProject } from "../model/sample";
import { mm } from "../model/units";
import { placementWarnings } from "./warnings";

const shelf = pieceId("shelf");
const niche = pieceId("niche");
const move = (id: typeof shelf, wall: string, offset: number, elevation: number): Command => ({
  type: "movePiece",
  pieceId: id,
  mount: { wallId: wallId(wall), side: "left", offset: mm(offset), elevation: mm(elevation) },
});
const run = (...commands: Command[]): Project => commands.reduce(apply, sampleProject);
const texts = (project: Project) => placementWarnings(project, starterCatalog).map((w) => w.text);

describe("placementWarnings", () => {
  it("warns that the sample niche covers the window", () => {
    expect(placementWarnings(sampleProject, starterCatalog)).toEqual([{ item: { kind: "piece", id: niche }, text: "Nicho sobrepõe a janela" }]);
  });

  it("says nothing once every piece is clear", () => {
    expect(texts(run(move(niche, "w3", 3000, 1800)))).toEqual([]);
  });

  it("names the door, the blocked zone and the wall edge", () => {
    const clearNiche = move(niche, "w3", 3000, 1800);
    expect(texts(run(clearNiche, move(shelf, "w1", 500, 1000)))).toEqual(["Prateleira sobrepõe a porta"]);
    expect(texts(run(clearNiche, move(shelf, "w2", 1800, 300)))).toEqual(["Prateleira sobrepõe uma zona impedida"]);
    expect(texts(run(clearNiche, move(shelf, "w2", 2500, 1500)))).toEqual(["Prateleira sai da parede"]);
  });

  it("warns on both pieces when they overlap", () => {
    const project = run(move(niche, "w3", 3000, 1800), move(shelf, "w3", 3100, 1900));
    expect(texts(project).sort()).toEqual(["Nicho sobrepõe a peça Prateleira", "Prateleira sobrepõe a peça Nicho"]);
  });
});

describe("placementWarnings for openings", () => {
  const clearNiche = move(niche, "w3", 3000, 1800);
  const door = sampleProject.openings[openingId("door")] as Extract<Opening, { kind: "door" }>;
  const window = sampleProject.openings[openingId("window")] as Extract<Opening, { kind: "window" }>;
  const update = (opening: Opening): Command => ({ type: "updateOpening", opening });

  it("names the opening that leaves the wall or rises above it", () => {
    expect(placementWarnings(run(clearNiche, update({ ...door, rect: { ...door.rect, offset: mm(3500) } })), starterCatalog)).toEqual([
      { item: { kind: "opening", id: door.id }, text: "Porta door sai da parede" },
    ]);
    expect(texts(run(clearNiche, update({ ...window, rect: { ...window.rect, elevation: mm(1500) } })))).toEqual([
      "Janela window é mais alta que a parede",
    ]);
  });

  it("warns on both openings when they overlap", () => {
    const second: Command = { type: "addOpening", opening: { ...door, id: openingId("o1"), rect: { ...door.rect, offset: mm(1000) } } };
    expect(texts(run(clearNiche, second))).toEqual(["Porta door sobrepõe a porta o1", "Porta o1 sobrepõe a porta door"]);
  });

  it("only warns after a wall gets thicker, leaving the door where it was", () => {
    const thick = run(clearNiche, { type: "resizeWall", wallId: wallId("w4"), thickness: mm(1000), height: mm(2600) });
    expect(thick.openings[door.id].rect.offset).toBe(400);
    expect(texts(thick)).toContain("Porta door sai da parede");
  });
});
