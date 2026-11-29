import { describe, expect, it } from "vitest";
import { starterCatalog } from "../model/catalog";
import { apply } from "../model/commands";
import { zoneId } from "../model/ids";
import { sampleProject } from "../model/sample";
import { vec2 } from "../model/units";
import { projectTree } from "./tree";

describe("projectTree", () => {
  it("lists each wall with what hangs on it", () => {
    expect(projectTree(sampleProject, starterCatalog)).toEqual([
      { value: "wall:w1", label: "Parede w1 · 4000 mm", children: [{ value: "opening:door", label: "Porta door" }] },
      { value: "wall:w2", label: "Parede w2 · 3000 mm", children: [{ value: "zone:radiator", label: "Zona radiator" }] },
      {
        value: "wall:w3",
        label: "Parede w3 · 4000 mm",
        children: [
          { value: "opening:window", label: "Janela window" },
          { value: "piece:niche", label: "Nicho niche" },
        ],
      },
      { value: "wall:w4", label: "Parede w4 · 3000 mm", children: [{ value: "piece:shelf", label: "Prateleira shelf" }] },
    ]);
  });

  it("adds floor zones under their own root, and leaves bare walls without children", () => {
    const project = apply(
      { ...sampleProject, openings: {}, zones: {}, pieces: {} },
      { type: "addZone", zone: { kind: "floor", id: zoneId("rug"), polygon: [vec2(0, 0), vec2(1000, 0), vec2(0, 1000)] } },
    );
    const tree = projectTree(project, starterCatalog);
    expect(tree[0]).toEqual({ value: "wall:w1", label: "Parede w1 · 4000 mm" });
    expect(tree.at(-1)).toEqual({ value: "floor-zones", label: "Zonas de piso", children: [{ value: "zone:rug", label: "Zona de piso rug" }] });
  });
});
