import { describe, expect, it } from "vitest";
import { openingId, wallId } from "../model/ids";
import { lookup, type DoorHinge, type Opening, type WallSide } from "../model/project";
import { sampleProject } from "../model/sample";
import { mm } from "../model/units";
import { dimension, openingSymbol, wallFootprint, zoneStrip } from "./drawing";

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
  const rect = { offset: mm(400), width: mm(800) };
  const window: Opening = { id: openingId("o"), wallId: w1.id, kind: "window", rect: { ...rect, elevation: mm(1000), height: mm(1200) } };
  const door = (side: WallSide, hinge: DoorHinge): Opening => ({
    id: openingId("o"),
    wallId: w1.id,
    kind: "door",
    rect: { ...rect, height: mm(2100) },
    swing: { side, hinge },
  });
  const near = (p: { x: number; y: number }, x: number, y: number) => {
    expect(p.x).toBeCloseTo(x);
    expect(p.y).toBeCloseTo(y);
  };

  it("cuts the wall across its full thickness over the span", () => {
    expect(openingSymbol(sampleProject, w1, window, 2).cut).toEqual([
      { x: 400, y: 77 },
      { x: 1200, y: 77 },
      { x: 1200, y: -77 },
      { x: 400, y: -77 },
    ]);
  });

  it("swings a door leaf from its hinge toward its side, with an arc to the other jamb", () => {
    const { lines } = openingSymbol(sampleProject, w1, door("left", "start"), 0);
    const [leafFrom, leafTo] = lines[2];
    near(leafFrom, 400, 75);
    near(leafTo, 400, 875);
    const arc = lines[3];
    near(arc[0], 400, 875);
    near(arc[arc.length - 1], 1200, 75);
    for (const p of arc) expect(Math.hypot(p.x - 400, p.y - 75)).toBeCloseTo(800);
  });

  it("puts the leaf on the other face or at the other jamb when the swing says so", () => {
    near(openingSymbol(sampleProject, w1, door("right", "start"), 0).lines[2][1], 400, -875);
    const atEnd = openingSymbol(sampleProject, w1, door("left", "end"), 0).lines;
    near(atEnd[2][0], 1200, 75);
    near(atEnd[2][1], 1200, 875);
    near(atEnd[3][atEnd[3].length - 1], 400, 75);
    near(openingSymbol(sampleProject, w1, door("right", "end"), 0).lines[2][1], 1200, -875);
  });

  it("draws a window as both faces and a glass line across the span", () => {
    const { lines } = openingSymbol(sampleProject, w1, window, 0);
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
  it("sits on the given side of a to b, with the rounded length", () => {
    const front = dimension({ x: 0, y: 0 }, { x: 4000, y: 0 }, "right", style);
    expect(front.line).toEqual([{ x: 0, y: -400 }, { x: 4000, y: -400 }]);
    expect(front.label).toBe("4000");
    expect(front.text).toEqual({ at: { x: 2000, y: -480 }, angle: 0 });

    expect(dimension({ x: 0, y: 0 }, { x: 4000, y: 0 }, "left", style).line[0].y).toBe(400);
    const back = dimension({ x: 4000, y: 3000 }, { x: 0, y: 3000 }, "right", style);
    expect(back.line[0].y).toBe(3400);
  });

  it("extends from the wall past the dimension line, with a tick at each end", () => {
    const right = dimension({ x: 4000, y: 0 }, { x: 4000, y: 3000 }, "right", style);
    expect(right.extensions[0]).toEqual([{ x: 4100, y: 0 }, { x: 4450, y: 0 }]);
    const [[p, q]] = right.ticks;
    expect(Math.hypot(q.x - p.x, q.y - p.y)).toBeCloseTo(100);
    expect((p.x + q.x) / 2).toBeCloseTo(4400);
  });

  it("never turns the text upside down", () => {
    const angle = (ax: number, ay: number, bx: number, by: number) => dimension({ x: ax, y: ay }, { x: bx, y: by }, "right", style).text.angle;
    expect(angle(4000, 3000, 0, 3000)).toBeCloseTo(0);
    expect(angle(0, 3000, 0, 0)).toBe(-90);
    expect(angle(4000, 0, 4000, 3000)).toBe(-90);
    expect(angle(3000, 3000, 0, 0)).toBeCloseTo(-45);
    expect(angle(0, 3000, 3000, 0)).toBeCloseTo(45);
  });

  it("rounds a diagonal length to whole millimetres", () => {
    expect(dimension({ x: 0, y: 0 }, { x: 1000, y: 1000 }, "right", style).label).toBe("1414");
  });
});
