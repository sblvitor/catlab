import { describe, expect, it } from "vitest";
import { openingRect, rectFitsWall, rectsOverlap, slideOnWall, wallDirection, wallLength } from "./geometry";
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
    const door: Opening = { id: openingId("d"), wallId: wallId("w1"), kind: "door", rect: { offset: mm(400), width: mm(800), height: mm(2100) } };
    expect(openingRect(door)).toEqual(rect(400, 0, 800, 2100));
  });

  it("cannot represent a door with a sill", () => {
    // @ts-expect-error doors have no elevation
    const door: Opening = { id: openingId("d"), wallId: wallId("w1"), kind: "door", rect: rect(400, 300, 800, 2100) };
    expect(door.kind).toBe("door");
  });
});

describe("slideOnWall", () => {
  const shelf = { width: mm(600), height: mm(30) };

  it("snaps to 10 mm", () => {
    expect(slideOnWall(project, w1, shelf, 1234.4, 567)).toEqual({ offset: 1230, elevation: 570 });
  });

  it("stops at the start of the wall and at the floor", () => {
    expect(slideOnWall(project, w1, shelf, -200, -3)).toEqual({ offset: 0, elevation: 0 });
  });

  it("stops where the piece reaches the end of the wall and the top", () => {
    expect(slideOnWall(project, w1, shelf, 4800, 2590)).toEqual({ offset: 4400, elevation: 2570 });
  });

  it("stays inside a wall whose length is not a whole number", () => {
    const diagonal: Wall = { ...w1, b: nodeId("far") };
    const tilted: Project = { ...project, nodes: { ...project.nodes, [nodeId("far")]: { id: nodeId("far"), at: vec2(1000, 1000) } } };
    const placed = slideOnWall(tilted, diagonal, shelf, 900, 1000);
    expect(placed.offset).toBe(814);
    expect(rectFitsWall(tilted, diagonal, { ...placed, ...shelf })).toBe(true);
  });

  it("stops at the end of the face the piece hangs on, corner included", () => {
    const w4 = lookup(sampleProject.walls, wallId("w4"));
    expect(slideOnWall(sampleProject, w4, "left", shelf, 2900, 1200).offset).toBe(2325);
    expect(slideOnWall(sampleProject, w4, "left", shelf, -200, 1200).offset).toBe(75);
    expect(slideOnWall(sampleProject, w4, "right", shelf, 2900, 1200).offset).toBe(2475);
    expect(slideOnWall(sampleProject, w4, "right", shelf, -200, 1200).offset).toBe(-75);
  });

  it("pins a piece wider or taller than the wall to the corner", () => {
    expect(slideOnWall(project, w1, { width: mm(6000), height: mm(3000) }, 300, 300)).toEqual({ offset: 0, elevation: 0 });
  });
});
