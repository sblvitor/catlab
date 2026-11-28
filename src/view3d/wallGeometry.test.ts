import { describe, expect, it } from "vitest";
import { openingRect, wallLength } from "../model/geometry";
import { byId, nodeId, openingId, wallId } from "../model/ids";
import type { Project, Wall, WallRect } from "../model/project";
import { sampleProject } from "../model/sample";
import { mm, vec2 } from "../model/units";
import { wallFaceExtents, wallFrame, wallGrid, wallMesh, type WallGrid } from "./wallGeometry";

const wall = (id: string) => sampleProject.walls[wallId(id)];
const rect = (offset: number, elevation: number, width: number, height: number): WallRect => ({
  offset: mm(offset),
  elevation: mm(elevation),
  width: mm(width),
  height: mm(height),
});

function sampleGrid(id: string): WallGrid {
  const w = wall(id);
  const holes = Object.values(sampleProject.openings)
    .filter((o) => o.wallId === w.id)
    .map(openingRect);
  return wallGrid(wallLength(sampleProject, w), w.height, holes);
}

function solidAt({ offsets, elevations, solidByColumn }: WallGrid, offset: number, elevation: number): boolean {
  const col = offsets.findIndex((_, k) => offset > offsets[k] && offset < offsets[k + 1]);
  const row = elevations.findIndex((_, k) => elevation > elevations[k] && elevation < elevations[k + 1]);
  return solidByColumn[col][row];
}

function solidArea({ offsets, elevations, solidByColumn }: WallGrid): number {
  let area = 0;
  solidByColumn.forEach((column, col) =>
    column.forEach((isSolid, row) => {
      if (isSolid) area += (offsets[col + 1] - offsets[col]) * (elevations[row + 1] - elevations[row]);
    }),
  );
  return area;
}

describe("wallGrid", () => {
  it("leaves the door open down to the floor and keeps the rest solid", () => {
    const grid = sampleGrid("w1");
    expect(solidAt(grid, 800, 50)).toBe(false);
    expect(solidAt(grid, 800, 2000)).toBe(false);
    expect(solidAt(grid, 800, 2400)).toBe(true);
    expect(solidAt(grid, 300, 1000)).toBe(true);
    expect(solidAt(grid, 1300, 1000)).toBe(true);
    expect(solidArea(grid)).toBe(4000 * 2600 - 800 * 2100);
  });

  it("leaves the window open and keeps the sill and head solid", () => {
    const grid = sampleGrid("w3");
    expect(solidAt(grid, 2100, 1600)).toBe(false);
    expect(solidAt(grid, 2100, 500)).toBe(true);
    expect(solidAt(grid, 2100, 2400)).toBe(true);
    expect(solidAt(grid, 1000, 1600)).toBe(true);
    expect(solidArea(grid)).toBe(4000 * 2600 - 1200 * 1200);
  });

  it("handles a door at the wall start", () => {
    expect(solidArea(wallGrid(3000, 2600, [rect(0, 0, 800, 2100)]))).toBe(3000 * 2600 - 800 * 2100);
  });

  it("counts overlapping holes once", () => {
    const holes = [rect(500, 1000, 1000, 1000), rect(1000, 1500, 1000, 1000)];
    expect(solidArea(wallGrid(3000, 2600, holes))).toBe(3000 * 2600 - (1000 * 1000 * 2 - 500 * 500));
  });

  it("clips holes that run past the wall", () => {
    const holes = [rect(-200, 1000, 500, 500), rect(2800, 2400, 500, 500)];
    expect(solidArea(wallGrid(3000, 2600, holes))).toBe(3000 * 2600 - 300 * 500 - 200 * 200);
  });
});

describe("wallFaceExtents", () => {
  it("miters the corners of the sample room", () => {
    const half = 150 / 2;
    expect(wallFaceExtents(sampleProject, wall("w1"))).toEqual({
      left: { start: half, end: 4000 - half },
      right: { start: -half, end: 4000 + half },
    });
    expect(wallFaceExtents(sampleProject, wall("w2"))).toEqual({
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

describe("wallMesh", () => {
  const thickness = 0.15;

  function triangles({ positions, indices }: ReturnType<typeof wallMesh>) {
    const point = (k: number) => [positions[3 * k], positions[3 * k + 1], positions[3 * k + 2]];
    const result: number[][][] = [];
    for (let t = 0; t < indices.length; t += 3) result.push([point(indices[t]), point(indices[t + 1]), point(indices[t + 2])]);
    return result;
  }

  function signedVolume(mesh: ReturnType<typeof wallMesh>): number {
    return triangles(mesh).reduce((sum, [a, b, c]) => {
      const det = a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0]);
      return sum + det / 6;
    }, 0);
  }

  function unmatchedEdges(mesh: ReturnType<typeof wallMesh>): string[] {
    const key = (p: number[]) => p.map((x) => x.toFixed(5)).join(",");
    const edges = new Map<string, number>();
    for (const tri of triangles(mesh)) {
      for (let e = 0; e < 3; e++) {
        const [p, q] = [key(tri[e]), key(tri[(e + 1) % 3])];
        if (p === q) continue;
        edges.set(`${p}>${q}`, (edges.get(`${p}>${q}`) ?? 0) + 1);
      }
    }
    return [...edges].filter(([edge, count]) => {
      const [p, q] = edge.split(">");
      return count !== (edges.get(`${q}>${p}`) ?? 0);
    }).map(([edge]) => edge);
  }

  it("builds a closed, outward-facing door wall with mitered ends", () => {
    const mesh = wallMesh(sampleProject, wall("w1"));
    const doorWall = 4 * 2.6 - 0.8 * 2.1;
    expect(signedVolume(mesh)).toBeCloseTo(doorWall * thickness, 5);
    expect(unmatchedEdges(mesh)).toEqual([]);
  });

  it("builds a closed, outward-facing window wall", () => {
    const mesh = wallMesh(sampleProject, wall("w3"));
    const windowWall = 4 * 2.6 - 1.2 * 1.2;
    expect(signedVolume(mesh)).toBeCloseTo(windowWall * thickness, 5);
    expect(unmatchedEdges(mesh)).toEqual([]);
  });

  it("stays closed with openings closer than half a thickness to the corners", () => {
    const project: Project = {
      ...sampleProject,
      openings: byId([
        { id: openingId("near-start"), wallId: wallId("w1"), kind: "door", rect: { offset: mm(30), width: mm(800), height: mm(2100) } },
        {
          id: openingId("near-end"),
          wallId: wallId("w1"),
          kind: "window",
          rect: { offset: mm(3180), elevation: mm(1000), width: mm(800), height: mm(1000) },
        },
      ]),
    };
    const mesh = wallMesh(project, wall("w1"));
    expect(unmatchedEdges(mesh)).toEqual([]);
    expect(signedVolume(mesh)).toBeGreaterThan(0);
  });

  it("places the sample room in metres with y up and plan y flipped to -z", () => {
    const { positions } = wallMesh(sampleProject, wall("w3"));
    const axis = (k: number) => positions.filter((_, i) => i % 3 === k);
    expect([Math.min(...axis(0)), Math.max(...axis(0))]).toEqual([expect.closeTo(-0.075), expect.closeTo(4.075)]);
    expect([Math.min(...axis(1)), Math.max(...axis(1))]).toEqual([0, expect.closeTo(2.6)]);
    expect([Math.min(...axis(2)), Math.max(...axis(2))]).toEqual([expect.closeTo(-3.075), expect.closeTo(-2.925)]);
  });
});

describe("wallFrame", () => {
  const diagonal: Wall = { id: wallId("diagonal"), a: nodeId("p"), b: nodeId("q"), thickness: mm(150), height: mm(2600) };
  const tilted: Pick<Project, "nodes"> = {
    nodes: byId([
      { id: nodeId("p"), at: vec2(500, -200) },
      { id: nodeId("q"), at: vec2(3500, 3800) },
    ]),
  };

  it.each([
    ["a sample wall", sampleProject, wall("w4")],
    ["a diagonal wall", tilted, diagonal],
  ])("maps a world point back to the wall coordinates it came from on %s", (_, project, w) => {
    const frame = wallFrame(project, w);
    for (const [offset, elevation, towardLeft] of [[0, 0, 0], [1234, 1800, 75], [2500, 30, -400]]) {
      const back = frame.toWall(frame.point(offset, elevation, towardLeft));
      expect(back.offset).toBeCloseTo(offset, 6);
      expect(back.elevation).toBeCloseTo(elevation, 6);
      expect(back.towardLeft).toBeCloseTo(towardLeft, 6);
    }
  });
});
