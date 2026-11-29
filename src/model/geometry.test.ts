import { describe, expect, it } from "vitest";
import { apply } from "./commands";
import { openingRect, rectFitsWall, rectsOverlap, slideOnWall, usableSpan, wallDirection, wallFaceExtents, wallLength } from "./geometry";
import { byId, nodeId, openingId, wallId } from "./ids";
import { lookup, type Opening, type Project, type Wall, type WallRect } from "./project";
import { sampleProject } from "./sample";
import { mm, vec2 } from "./units";

const rect = (offset: number, elevation: number, width: number, height: number): WallRect => ({
  offset: mm(offset),
  elevation: mm(elevation),
  width: mm(width),
  height: mm(height),
});

const corner = nodeId("corner");
const project: Project = {
  version: 1,
  nodes: byId([
    { id: nodeId("start"), at: vec2(0, 0) },
    { id: corner, at: vec2(3000, 4000) },
    { id: nodeId("end"), at: vec2(3000, 0) },
  ]),
  walls: byId([
    { id: wallId("w1"), a: nodeId("start"), b: corner, thickness: mm(150), height: mm(2600) },
    { id: wallId("w2"), a: corner, b: nodeId("end"), thickness: mm(150), height: mm(2600) },
  ]),
  openings: {},
  zones: {},
  pieces: {},
};
const [w1, w2] = Object.values(project.walls);

describe("walls", () => {
  it("measures length and direction from its nodes", () => {
    expect(wallLength(project, w1)).toBe(5000);
    expect(wallDirection(project, w1)).toEqual({ x: 0.6, y: 0.8 });
  });

  it("moving a shared node changes both adjacent walls", () => {
    const moved: Project = { ...project, nodes: { ...project.nodes, [corner]: { id: corner, at: vec2(0, 4000) } } };
    expect(wallLength(moved, w1)).toBe(4000);
    expect(wallLength(moved, w2)).toBe(5000);
  });
});

describe("wallFaceExtents", () => {
  it("miters the corners of the sample room", () => {
    const half = 150 / 2;
    expect(wallFaceExtents(sampleProject, lookup(sampleProject.walls, wallId("w1")))).toEqual({
      left: { start: half, end: 4000 - half },
      right: { start: -half, end: 4000 + half },
    });
    expect(wallFaceExtents(sampleProject, lookup(sampleProject.walls, wallId("w2")))).toEqual({
      left: { start: half, end: 3000 - half },
      right: { start: -half, end: 3000 + half },
    });
  });

  it("squares the ends where two walls are nearly collinear or fold back sharply", () => {
    const corner = (degrees: number, otherThickness: number) => {
      const r = (degrees * Math.PI) / 180;
      const first: Wall = { id: wallId("first"), a: nodeId("p"), b: nodeId("q"), thickness: mm(150), height: mm(2600) };
      const second: Wall = { id: wallId("second"), a: nodeId("q"), b: nodeId("s"), thickness: mm(otherThickness), height: mm(2600) };
      const project: Project = {
        ...sampleProject,
        nodes: byId([
          { id: nodeId("p"), at: vec2(0, 0) },
          { id: nodeId("q"), at: vec2(3000, 0) },
          { id: nodeId("s"), at: vec2(3000 + Math.round(3000 * Math.cos(r)), Math.round(3000 * Math.sin(r))) },
        ]),
        walls: byId([first, second]),
        openings: {},
      };
      return wallFaceExtents(project, first);
    };
    expect(corner(2, 100)).toEqual({ left: { start: 0, end: 3000 }, right: { start: 0, end: 3000 } });
    expect(corner(170, 150)).toEqual({ left: { start: 0, end: 3000 }, right: { start: 0, end: 3000 } });
  });

  it("squares the ends of a free-standing wall", () => {
    const lone: Wall = { id: wallId("lone"), a: nodeId("p"), b: nodeId("q"), thickness: mm(100), height: mm(2600) };
    const project: Project = {
      ...sampleProject,
      nodes: byId([
        { id: nodeId("p"), at: vec2(0, 0) },
        { id: nodeId("q"), at: vec2(3000, 4000) },
      ]),
      walls: byId([lone]),
      openings: {},
    };
    expect(wallFaceExtents(project, lone)).toEqual({ left: { start: 0, end: 5000 }, right: { start: 0, end: 5000 } });
  });
});

describe("rectsOverlap", () => {
  const a = rect(0, 0, 1000, 1000);

  it("does not count touching edges as overlap", () => {
    expect(rectsOverlap(a, rect(1000, 0, 500, 500))).toBe(false);
    expect(rectsOverlap(a, rect(0, 1000, 500, 500))).toBe(false);
    expect(rectsOverlap(a, rect(-500, 0, 500, 500))).toBe(false);
    expect(rectsOverlap(a, rect(0, -500, 500, 500))).toBe(false);
  });

  it("detects a 1 mm overlap on either axis", () => {
    expect(rectsOverlap(a, rect(999, 0, 500, 500))).toBe(true);
    expect(rectsOverlap(rect(0, 999, 500, 500), a)).toBe(true);
  });
});

describe("openingRect", () => {
  it("puts doors on the floor", () => {
    const door: Opening = { id: openingId("d"), wallId: wallId("w1"), kind: "door", rect: { offset: mm(400), width: mm(800), height: mm(2100) }, swing: { side: "left", hinge: "start" } };
    expect(openingRect(door)).toEqual(rect(400, 0, 800, 2100));
  });

  it("cannot represent a door with a sill", () => {
    // @ts-expect-error doors have no elevation
    const door: Opening = { id: openingId("d"), wallId: wallId("w1"), kind: "door", rect: rect(400, 300, 800, 2100), swing: { side: "left", hinge: "start" } };
    expect(door.kind).toBe("door");
  });
});

describe("slideOnWall", () => {
  const shelf = { width: mm(600), height: mm(30) };

  it("snaps to 10 mm", () => {
    expect(slideOnWall(project, w1, "left", shelf, 1234.4, 567)).toEqual({ offset: 1230, elevation: 570 });
  });

  it("stops at the start of the wall and at the floor", () => {
    expect(slideOnWall(project, w1, "left", shelf, -200, -3)).toEqual({ offset: 0, elevation: 0 });
  });

  it("stops where the piece reaches the end of its face and the top", () => {
    expect(slideOnWall(project, w1, "right", shelf, 4800, 2590)).toEqual({ offset: 4175, elevation: 2570 });
  });

  it("stays inside a wall whose length is not a whole number", () => {
    const diagonal: Wall = { ...w1, b: nodeId("far") };
    const tilted: Project = { ...project, nodes: { ...project.nodes, [nodeId("far")]: { id: nodeId("far"), at: vec2(1000, 1000) } } };
    const placed = slideOnWall(tilted, diagonal, "left", shelf, 900, 1000);
    expect(placed.offset).toBe(814);
    expect(rectFitsWall(tilted, diagonal, "left", { ...placed, ...shelf })).toBe(true);
  });

  it("stops at the end of the face the piece hangs on, corner included", () => {
    const w4 = lookup(sampleProject.walls, wallId("w4"));
    expect(slideOnWall(sampleProject, w4, "left", shelf, 2900, 1200).offset).toBe(2325);
    expect(slideOnWall(sampleProject, w4, "left", shelf, -200, 1200).offset).toBe(75);
    expect(slideOnWall(sampleProject, w4, "right", shelf, 2900, 1200).offset).toBe(2475);
    expect(slideOnWall(sampleProject, w4, "right", shelf, -200, 1200).offset).toBe(-75);
  });

  it("pins a piece wider or taller than the wall to the corner", () => {
    expect(slideOnWall(project, w1, "left", { width: mm(6000), height: mm(3000) }, 300, 300)).toEqual({ offset: 0, elevation: 0 });
  });
});

describe("usableSpan", () => {
  const tee = apply(sampleProject, {
    type: "addWall",
    wallId: wallId("w5"),
    from: { node: nodeId("n2") },
    to: { at: vec2(4000, -1000), nodeId: nodeId("n5") },
    thickness: mm(150),
    height: mm(2600),
  });
  const w1 = lookup(tee.walls, wallId("w1"));
  const shelf = { width: mm(600), height: mm(30) };

  it("is the face at a mitred corner", () => {
    expect(usableSpan(sampleProject, lookup(sampleProject.walls, wallId("w1")), "left")).toEqual({ start: 75, end: 3925 });
    expect(usableSpan(sampleProject, lookup(sampleProject.walls, wallId("w1")), "right")).toEqual({ start: -75, end: 4075 });
  });

  it("stops both faces short of a wall crossing in T, while the face itself still reaches the node", () => {
    expect(usableSpan(tee, w1, "left")).toEqual({ start: 75, end: 3925 });
    expect(usableSpan(tee, w1, "right")).toEqual({ start: -75, end: 3925 });
    expect(wallFaceExtents(tee, w1).right.end).toBe(4000);
  });

  it("cuts through only where both faces are usable", () => {
    expect(usableSpan(tee, w1, "through")).toEqual({ start: 75, end: 3925 });
    expect(usableSpan(sampleProject, lookup(sampleProject.walls, wallId("w1")), "through")).toEqual({ start: 75, end: 3925 });
  });

  it("keeps fitting and sliding pieces out of the T", () => {
    expect(rectFitsWall(tee, w1, "right", { ...shelf, offset: mm(3325), elevation: mm(1000) })).toBe(true);
    expect(rectFitsWall(tee, w1, "right", { ...shelf, offset: mm(3326), elevation: mm(1000) })).toBe(false);
    expect(slideOnWall(tee, w1, "right", shelf, 3900, 1000).offset).toBe(3325);
  });
});
