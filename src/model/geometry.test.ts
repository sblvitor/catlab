import { describe, expect, it } from "vitest";
import { openingRect, rectsOverlap, wallDirection, wallLength } from "./geometry";
import { byId, nodeId, openingId, wallId } from "./ids";
import type { Opening, Project, WallRect } from "./project";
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
