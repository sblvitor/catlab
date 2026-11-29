import { describe, expect, it } from "vitest";
import { apply, type Command } from "../model/commands";
import { nodeId, wallId } from "../model/ids";
import { lookup } from "../model/project";
import { sampleProject } from "../model/sample";
import { mm, vec2 } from "../model/units";
import { dimension, openingSymbol, roomCentres, wallFootprint, zoneStrip } from "./drawing";

const centre = { x: 2000, y: 1500 };
const style = { start: 100, offset: 400, tick: 50, textGap: 80 };

describe("wallFootprint", () => {
  it("draws the mitred outline of a room wall, inner face on the left", () => {
    expect(wallFootprint(sampleProject, lookup(sampleProject.walls, wallId("w1")))).toEqual([
      { x: 75, y: 75 },
      { x: 3925, y: 75 },
      { x: 4075, y: -75 },
      { x: -75, y: -75 },
    ]);
  });
});

describe("openingSymbol", () => {
  const w1 = lookup(sampleProject.walls, wallId("w1"));
  const span = { offset: 400, width: 800 };
  const near = (p: { x: number; y: number }, x: number, y: number) => {
    expect(p.x).toBeCloseTo(x);
    expect(p.y).toBeCloseTo(y);
  };

  it("cuts the wall across its full thickness over the span", () => {
    expect(openingSymbol(sampleProject, w1, "window", span, centre, 2).cut).toEqual([
      { x: 400, y: 77 },
      { x: 1200, y: 77 },
      { x: 1200, y: -77 },
      { x: 400, y: -77 },
    ]);
  });

  it("swings a door leaf from its start toward the room, with an arc to the other jamb", () => {
    const { lines } = openingSymbol(sampleProject, w1, "door", span, centre, 0);
    const [leafFrom, leafTo] = lines[2];
    near(leafFrom, 400, 75);
    near(leafTo, 400, 875);
    const arc = lines[3];
    near(arc[0], 400, 875);
    near(arc[arc.length - 1], 1200, 75);
    for (const p of arc) expect(Math.hypot(p.x - 400, p.y - 75)).toBeCloseTo(800);

    const outward = openingSymbol(sampleProject, w1, "door", span, { x: 2000, y: -1500 }, 0).lines[2][1];
    near(outward, 400, -875);
  });

  it("draws a window as both faces and a glass line across the span", () => {
    const { lines } = openingSymbol(sampleProject, w1, "window", span, centre, 0);
    const across = lines.filter((line) => line[0].x === 400 && line[1].x === 1200).map((line) => line[0].y);
    expect(across).toEqual([75, -75, 0]);
  });
});

describe("zoneStrip", () => {
  it("lies just outside the face on the zone's side", () => {
    const w1 = lookup(sampleProject.walls, wallId("w1"));
    expect(zoneStrip(sampleProject, w1, "left", { offset: 1000, width: 600 }, 50)).toEqual([
      { x: 1000, y: 75 },
      { x: 1600, y: 75 },
      { x: 1600, y: 125 },
      { x: 1000, y: 125 },
    ]);
    expect(zoneStrip(sampleProject, w1, "right", { offset: 1000, width: 600 }, 50)[2]).toEqual({ x: 1600, y: -125 });
  });
});

describe("dimension", () => {
  it("sits outside the room, away from the centre, with the rounded length", () => {
    const front = dimension({ x: 0, y: 0 }, { x: 4000, y: 0 }, centre, style);
    expect(front.line).toEqual([{ x: 0, y: -400 }, { x: 4000, y: -400 }]);
    expect(front.label).toBe("4000");
    expect(front.text).toEqual({ at: { x: 2000, y: -480 }, angle: 0 });

    const back = dimension({ x: 4000, y: 3000 }, { x: 0, y: 3000 }, centre, style);
    expect(back.line[0].y).toBe(3400);
  });

  it("extends from the wall past the dimension line, with a tick at each end", () => {
    const right = dimension({ x: 4000, y: 0 }, { x: 4000, y: 3000 }, centre, style);
    expect(right.extensions[0]).toEqual([{ x: 4100, y: 0 }, { x: 4450, y: 0 }]);
    const [[p, q]] = right.ticks;
    expect(Math.hypot(q.x - p.x, q.y - p.y)).toBeCloseTo(100);
    expect((p.x + q.x) / 2).toBeCloseTo(4400);
  });

  it("never turns the text upside down", () => {
    const angle = (ax: number, ay: number, bx: number, by: number) => dimension({ x: ax, y: ay }, { x: bx, y: by }, centre, style).text.angle;
    expect(angle(4000, 3000, 0, 3000)).toBeCloseTo(0);
    expect(angle(0, 3000, 0, 0)).toBe(-90);
    expect(angle(4000, 0, 4000, 3000)).toBe(-90);
    expect(angle(3000, 3000, 0, 0)).toBeCloseTo(-45);
    expect(angle(0, 3000, 3000, 0)).toBeCloseTo(45);
  });

  it("rounds a diagonal length to whole millimetres", () => {
    expect(dimension({ x: 0, y: 0 }, { x: 1000, y: 1000 }, centre, style).label).toBe("1414");
  });
});

describe("roomCentres", () => {
  it("gives each room its own centre, so dimensions stay outside both", () => {
    const size = { thickness: mm(150), height: mm(2600) };
    const second: Command[] = [
      { type: "addWall", wallId: wallId("w5"), from: { at: vec2(6000, 0), nodeId: nodeId("a") }, to: { at: vec2(10000, 0), nodeId: nodeId("b") }, ...size },
      { type: "addWall", wallId: wallId("w6"), from: { node: nodeId("b") }, to: { at: vec2(10000, 2000), nodeId: nodeId("c") }, ...size },
    ];
    const centres = roomCentres(second.reduce(apply, sampleProject));
    expect(centres.get(nodeId("n2"))).toEqual(centre);
    expect(centres.get(nodeId("a"))).toEqual({ x: 26000 / 3, y: 2000 / 3 });
    expect(centres.get(nodeId("c"))).toBe(centres.get(nodeId("a")));
  });
});
