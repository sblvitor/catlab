import { describe, expect, it } from "vitest";
import { openingRect, wallLength } from "../model/geometry";
import { byId, nodeId, wallId } from "../model/ids";
import type { Project, Wall, WallRect } from "../model/project";
import { sampleProject } from "../model/sample";
import { mm, vec2 } from "../model/units";
import { wallFaceExtents, wallGrid, wallMesh, type WallGrid } from "./wallGeometry";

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

function solidAt({ us, vs, solid }: WallGrid, u: number, v: number): boolean {
  const i = us.findIndex((_, k) => u > us[k] && u < us[k + 1]);
  const j = vs.findIndex((_, k) => v > vs[k] && v < vs[k + 1]);
  return solid[i][j];
}

function solidArea({ us, vs, solid }: WallGrid): number {
  let area = 0;
  solid.forEach((column, i) =>
    column.forEach((isSolid, j) => {
      if (isSolid) area += (us[i + 1] - us[i]) * (vs[j + 1] - vs[j]);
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
  // 150 mm walls meeting at right angles: the inner face is shortened and the outer face extended by half a thickness.
  it("miters the corners of the sample room", () => {
    expect(wallFaceExtents(sampleProject, wall("w1"))).toEqual({
      left: { start: 75, end: 3925 },
      right: { start: -75, end: 4075 },
    });
    expect(wallFaceExtents(sampleProject, wall("w2"))).toEqual({
      left: { start: 75, end: 2925 },
      right: { start: -75, end: 3075 },
    });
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
  function triangles({ positions, indices }: ReturnType<typeof wallMesh>) {
    const point = (k: number) => [positions[3 * k], positions[3 * k + 1], positions[3 * k + 2]];
    const result: number[][][] = [];
    for (let t = 0; t < indices.length; t += 3) result.push([point(indices[t]), point(indices[t + 1]), point(indices[t + 2])]);
    return result;
  }

  // Divergence theorem: positive only if every triangle winds outward.
  function volume(mesh: ReturnType<typeof wallMesh>): number {
    return triangles(mesh).reduce((sum, [a, b, c]) => {
      const det = a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0]);
      return sum + det / 6;
    }, 0);
  }

  // Every edge is matched by the same edge running the other way, so the solid is closed with no cracks or T-junctions.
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
    // Plan trapezoid (3850 inner + 4150 outer) / 2 × 150 mm, 2.6 m tall, minus the door through the full thickness.
    expect(volume(mesh)).toBeCloseTo(0.6 * 2.6 - 0.8 * 2.1 * 0.15, 5);
    expect(unmatchedEdges(mesh)).toEqual([]);
  });

  it("builds a closed, outward-facing window wall", () => {
    const mesh = wallMesh(sampleProject, wall("w3"));
    expect(volume(mesh)).toBeCloseTo(0.6 * 2.6 - 1.2 * 1.2 * 0.15, 5);
    expect(unmatchedEdges(mesh)).toEqual([]);
  });

  it("places the sample room in metres with y up and plan y flipped to -z", () => {
    const { positions } = wallMesh(sampleProject, wall("w3"));
    const axis = (k: number) => positions.filter((_, i) => i % 3 === k);
    expect([Math.min(...axis(0)), Math.max(...axis(0))]).toEqual([expect.closeTo(-0.075), expect.closeTo(4.075)]);
    expect([Math.min(...axis(1)), Math.max(...axis(1))]).toEqual([0, expect.closeTo(2.6)]);
    expect([Math.min(...axis(2)), Math.max(...axis(2))]).toEqual([expect.closeTo(-3.075), expect.closeTo(-2.925)]);
  });
});
