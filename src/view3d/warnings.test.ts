import { describe, expect, it } from "vitest";
import { starterCatalog } from "../model/catalog";
import { apply, type Command } from "../model/commands";
import { pieceId, wallId } from "../model/ids";
import type { Project } from "../model/project";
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
    expect(placementWarnings(sampleProject, starterCatalog)).toEqual([{ pieceId: niche, text: "Nicho sobrepõe a janela" }]);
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
