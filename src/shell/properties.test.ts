import { describe, expect, it } from "vitest";
import { starterCatalog } from "../model/catalog";
import { apply } from "../model/commands";
import { openingId, pieceId, wallId, zoneId } from "../model/ids";
import { sampleProject } from "../model/sample";
import { mm } from "../model/units";
import { inspect } from "./properties";
import type { Selection } from "./selection";

const selections: [Selection, string, string[]][] = [
  [{ kind: "wall", id: wallId("w2") }, "Parede w2", ["Espessura", "Altura"]],
  [{ kind: "opening", id: openingId("door") }, "Porta door", ["Offset", "Largura", "Altura", "Abre para", "Dobradiça"]],
  [{ kind: "opening", id: openingId("window") }, "Janela window", ["Offset", "Largura", "Altura", "Peitoril"]],
  [{ kind: "zone", id: zoneId("radiator") }, "Zona radiator", ["Lado", "Offset", "Elevação", "Largura", "Altura"]],
  [{ kind: "piece", id: pieceId("shelf") }, "Peça shelf · Prateleira", ["Lado", "Offset", "Elevação"]],
];

describe("inspect", () => {
  it("shows nothing without a selection", () => {
    expect(inspect(sampleProject, starterCatalog, null)).toBeNull();
  });

  it.each(selections)("titles %j and lists its fields", (selection, title, labels) => {
    const inspection = inspect(sampleProject, starterCatalog, selection)!;
    expect(inspection.title).toBe(title);
    expect(inspection.fields.map((f) => f.label)).toEqual(labels);
  });

  it.each(selections)("each field of %j changes only itself, and an unchanged value adds no step", (selection) => {
    const fields = inspect(sampleProject, starterCatalog, selection)!.fields;
    fields.forEach((field, index) => {
      const next =
        field.kind === "number"
          ? apply(sampleProject, field.command(mm(field.value + 10)))
          : apply(sampleProject, field.command(field.options.find((o) => o.value !== field.value)!.value));
      const after = inspect(next, starterCatalog, selection)!.fields;
      after.forEach((changed, i) => {
        if (i !== index) expect(changed.value).toBe(fields[i].value);
        else expect(changed.value).not.toBe(field.value);
      });
      const same = field.kind === "number" ? field.command(field.value) : field.command(field.value);
      expect(apply(sampleProject, same)).toBe(sampleProject);
    });
  });

  it("offers the door's swing side and hinge as two named options each", () => {
    const fields = inspect(sampleProject, starterCatalog, { kind: "opening", id: openingId("door") })!.fields;
    const choices = fields.flatMap((f) => (f.kind === "choice" ? [[f.label, f.value, f.options.map((o) => o.label)]] : []));
    expect(choices).toEqual([
      ["Abre para", "left", ["Esquerdo", "Direito"]],
      ["Dobradiça", "start", ["Início", "Fim"]],
    ]);
    const hinge = fields[4];
    if (hinge.kind !== "choice") throw new Error("hinge is a choice");
    expect(apply(sampleProject, hinge.command("end")).openings[openingId("door")]).toMatchObject({ swing: { side: "left", hinge: "end" } });
  });

  it("caps door and window heights and the sill at the wall height", () => {
    const maxima = (selection: Selection, project = sampleProject) =>
      inspect(project, starterCatalog, selection)!.fields.flatMap((f) => (f.kind === "number" && f.max !== undefined ? [[f.label, f.max]] : []));
    expect(maxima({ kind: "opening", id: openingId("door") })).toEqual([["Altura", 2600]]);
    expect(maxima({ kind: "opening", id: openingId("window") })).toEqual([
      ["Altura", 2600 - 1000],
      ["Peitoril", 2600 - 1200],
    ]);
    const low = apply(sampleProject, { type: "resizeWall", wallId: wallId("w3"), thickness: mm(150), height: mm(2000) });
    expect(maxima({ kind: "opening", id: openingId("window") }, low)).toEqual([
      ["Altura", 1000],
      ["Peitoril", 800],
    ]);
    expect(maxima({ kind: "wall", id: wallId("w1") })).toEqual([]);
    expect(maxima({ kind: "piece", id: pieceId("shelf") })).toEqual([]);
  });

  it("sets the window sill through its field", () => {
    const sill = inspect(sampleProject, starterCatalog, { kind: "opening", id: openingId("window") })!.fields[3];
    if (sill.kind !== "number") throw new Error("sill is numeric");
    const next = apply(sampleProject, sill.command(mm(900)));
    expect(next.openings[openingId("window")].rect).toMatchObject({ elevation: 900, offset: 1500, width: 1200, height: 1200 });
  });
});
