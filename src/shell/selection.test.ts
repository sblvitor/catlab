import { describe, expect, it } from "vitest";
import { apply } from "../model/commands";
import { openingId, pieceId, wallId, zoneId } from "../model/ids";
import { sampleProject } from "../model/sample";
import { vec2 } from "../model/units";
import { liveSelection, selectionFromKey, selectionKey, selectionWall, type Selection } from "./selection";

describe("selection", () => {
  it("drops a selection whose item is gone", () => {
    const window: Selection = { kind: "opening", id: openingId("window") };
    expect(liveSelection(sampleProject, window)).toBe(window);
    expect(liveSelection(apply(sampleProject, { type: "deleteWall", wallId: wallId("w3") }), window)).toBeNull();
  });

  it("finds the wall something hangs on", () => {
    expect(selectionWall(sampleProject, { kind: "wall", id: wallId("w1") })).toBe("w1");
    expect(selectionWall(sampleProject, { kind: "opening", id: openingId("window") })).toBe("w3");
    expect(selectionWall(sampleProject, { kind: "zone", id: zoneId("radiator") })).toBe("w2");
    expect(selectionWall(sampleProject, { kind: "piece", id: pieceId("shelf") })).toBe("w4");
    const rug = apply(sampleProject, { type: "addZone", zone: { kind: "floor", id: zoneId("rug"), polygon: [vec2(0, 0), vec2(1, 0), vec2(0, 1)] } });
    expect(selectionWall(rug, { kind: "zone", id: zoneId("rug") })).toBeNull();
    expect(selectionWall(sampleProject, null)).toBeNull();
  });

  it("round-trips through a tree value", () => {
    const shelf: Selection = { kind: "piece", id: pieceId("shelf") };
    expect(selectionFromKey(selectionKey(shelf))).toEqual(shelf);
    expect(selectionFromKey("floor-zones")).toBeNull();
    expect(selectionFromKey(null)).toBeNull();
  });
});
