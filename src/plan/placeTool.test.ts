import { describe, expect, it } from "vitest";
import { apply } from "../model/commands";
import { nodeId, openingId, wallId } from "../model/ids";
import { sampleProject } from "../model/sample";
import { mm, vec2 } from "../model/units";
import { placeCommand, placement, wallAt, type Placeable } from "./placeTool";

const at = (x: number, y: number) => {
  const hit = wallAt(sampleProject, { x, y }, 100);
  if (hit === null) throw new Error(`no wall near (${x}, ${y})`);
  return hit;
};
const place = (what: Placeable, x: number, y: number, typed = "") => placement(sampleProject, what, at(x, y), typed);

describe("wallAt", () => {
  it("projects the cursor on the nearest wall's centreline, measured from node a", () => {
    expect(wallAt(sampleProject, { x: 2000, y: 50 }, 100)).toEqual({ wallId: wallId("w1"), along: 2000, towardLeft: 50 });
    expect(wallAt(sampleProject, { x: 100, y: 300 }, 300)).toEqual({ wallId: wallId("w4"), along: 2700, towardLeft: 100 });
  });

  it("reports the side of the wall the cursor is on", () => {
    expect(wallAt(sampleProject, { x: 2000, y: -50 }, 100)?.towardLeft).toBe(-50);
  });

  it("measures distance from the wall face and misses beyond the tolerance", () => {
    expect(wallAt(sampleProject, { x: 2000, y: -200 }, 100)).toBeNull();
    expect(wallAt(sampleProject, { x: 2000, y: -200 }, 125)).toMatchObject({ wallId: wallId("w1") });
  });
});

describe("placement", () => {
  it("centres the opening on the cursor, snapped to 10 mm, at its preset size", () => {
    expect(place("door", 2003, 20)).toEqual({
      what: "door",
      wallId: wallId("w1"),
      side: "left",
      rect: { offset: 1600, elevation: 0, width: 800, height: 2100 },
      problem: null,
    });
    expect(place("window", 2003, 20).rect).toEqual({ offset: 1400, elevation: 1000, width: 1200, height: 1200 });
  });

  it("uses a typed width in millimetres", () => {
    expect(place("door", 2000, 0, "900").rect).toMatchObject({ offset: 1550, width: 900 });
    expect(place("door", 2000, 0, "0").rect.width).toBe(800);
    expect(place("door", 2000, 0, "900,4").rect.width).toBe(900);
    expect(place("door", 2000, 0, "900.5").rect.width).toBe(901);
  });

  it("keeps openings clear of the mitred corners at both ends", () => {
    expect(place("window", 100, 0).rect.offset).toBe(75);
    expect(place("window", 3900, 0).rect.offset).toBe(3925 - 1200);
    expect(place("window", 3900, -60).rect.offset).toBe(3925 - 1200);
  });

  it("keeps items out of a wall that crosses at a corner with three walls", () => {
    const tee = apply(sampleProject, {
      type: "addWall",
      wallId: wallId("w5"),
      from: { node: nodeId("n2") },
      to: { at: vec2(4000, -1000), nodeId: nodeId("n5") },
      thickness: mm(150),
      height: mm(2600),
    });
    const placeOnTee = (what: Placeable, x: number, y: number) => {
      const hit = wallAt(tee, { x, y }, 100);
      if (hit === null) throw new Error(`no wall near (${x}, ${y})`);
      return placement(tee, what, hit, "");
    };
    expect(placeOnTee("door", 3900, 30).rect.offset).toBe(3925 - 800);
    expect(placeOnTee("zone", 3900, 30).rect.offset).toBe(3925 - 600);
    expect(placeOnTee("zone", 3900, -100).rect.offset).toBe(3925 - 600);
  });

  it("reports no room when the width exceeds the wall", () => {
    expect(place("window", 2000, 0, "5000").problem).toEqual({ kind: "no-room" });
    expect(place("window", 2000, 0, "99999999999999999").problem).toEqual({ kind: "no-room" });
  });

  it("refuses a door or window taller than the wall, but not a zone", () => {
    const lowered = (height: number) => apply(sampleProject, { type: "resizeWall", wallId: wallId("w1"), thickness: mm(150), height: mm(height) });
    const on = (height: number, what: Placeable) => placement(lowered(height), what, at(2000, 0), "").problem;
    expect(on(2100, "door")).toBeNull();
    expect(on(2099, "door")).toEqual({ kind: "taller-than-wall" });
    expect(on(2200, "window")).toBeNull();
    expect(on(2199, "window")).toEqual({ kind: "taller-than-wall" });
    expect(on(1000, "zone")).toBeNull();
    expect(placeCommand(lowered(2099), placement(lowered(2099), "door", at(2000, 0), ""))).toBeNull();
  });

  it("refuses an opening over another opening on the same wall", () => {
    expect(place("window", 1000, 0).problem).toEqual({ kind: "overlaps-opening", openingId: openingId("door") });
    expect(place("door", 1500, 0).problem).toEqual({ kind: "overlaps-opening", openingId: openingId("door") });
    expect(place("door", 1500, 0, "600").problem).toBeNull();
  });

  it("puts a zone over the full wall height on the cursor's side, overlapping anything", () => {
    expect(place("zone", 50, 1500)).toMatchObject({
      wallId: wallId("w4"),
      side: "left",
      rect: { offset: 1200, elevation: 0, width: 600, height: 2600 },
      problem: null,
    });
    expect(place("zone", -50, 1500).side).toBe("right");
    expect(place("zone", 800, 20).problem).toBeNull();
  });

  it("clamps a zone to the face it sits on", () => {
    expect(place("zone", 10, 100).rect.offset).toBe(3000 - 75 - 600);
    expect(place("zone", -10, 100).rect.offset).toBe(3000 + 75 - 600);
  });
});

describe("placeCommand", () => {
  it("adds a door with a fresh id and no elevation", () => {
    const command = placeCommand(sampleProject, place("door", 2000, 0));
    expect(command).toEqual({
      type: "addOpening",
      opening: { id: "o1", wallId: "w1", kind: "door", rect: { offset: 1600, width: 800, height: 2100 }, swing: { side: "left", hinge: "start" } },
    });
    expect(Object.keys(apply(sampleProject, command!).openings)).toContain("o1");
  });

  it("opens a new door into the room whichever face the cursor is on", () => {
    const fromOutside = placeCommand(sampleProject, place("door", 2000, -60));
    expect(fromOutside).toMatchObject({ opening: { swing: { side: "left", hinge: "start" } } });
    const clockwise = { ...sampleProject, nodes: { ...sampleProject.nodes, n2: { id: nodeId("n2"), at: vec2(0, 3000) }, n4: { id: nodeId("n4"), at: vec2(4000, 0) } } };
    const hit = wallAt(clockwise, { x: -20, y: 2000 }, 100)!;
    expect(placeCommand(clockwise, placement(clockwise, "door", hit, ""))).toMatchObject({ opening: { wallId: "w1", swing: { side: "right" } } });
  });

  it("adds a window with its sill", () => {
    expect(placeCommand(sampleProject, place("window", 2000, 0))).toMatchObject({
      type: "addOpening",
      opening: { id: "o1", kind: "window", rect: { elevation: mm(1000), height: mm(1200) } },
    });
  });

  it("adds a wall zone on its side", () => {
    const command = placeCommand(sampleProject, place("zone", 50, 1500));
    expect(command).toEqual({
      type: "addZone",
      zone: { kind: "wall", id: "z1", wallId: "w4", side: "left", rect: { offset: 1200, elevation: 0, width: 600, height: 2600 } },
    });
    expect(Object.keys(apply(sampleProject, command!).zones)).toContain("z1");
  });

  it("emits nothing for a placement with a problem", () => {
    expect(placeCommand(sampleProject, place("window", 1000, 0))).toBeNull();
    expect(placeCommand(sampleProject, place("window", 2000, 0, "5000"))).toBeNull();
  });
});
