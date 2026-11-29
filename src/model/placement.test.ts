import { describe, expect, it } from "vitest";
import { nichoId, starterCatalog } from "./catalog";
import { apply } from "./commands";
import { byId, nodeId, openingId, pieceId, wallId, zoneId } from "./ids";
import { checkOpening, checkPlacement } from "./placement";
import { lookup, type Opening, type Piece, type Project, type WallSide } from "./project";
import { sampleProject } from "./sample";
import { mm, vec2 } from "./units";

const wall = wallId("w");
const piece = (offset: number, elevation: number, side: WallSide = "left", id = "candidate"): Piece => ({
  id: pieceId(id),
  typeId: nichoId,
  mount: { wallId: wall, side, offset: mm(offset), elevation: mm(elevation) },
});

const project: Project = {
  version: 1,
  nodes: byId([
    { id: nodeId("a"), at: vec2(0, 0) },
    { id: nodeId("b"), at: vec2(4000, 0) },
  ]),
  walls: byId([{ id: wall, a: nodeId("a"), b: nodeId("b"), thickness: mm(150), height: mm(2600) }]),
  openings: byId([
    {
      id: openingId("window"),
      wallId: wall,
      kind: "window",
      rect: { offset: mm(1000), elevation: mm(1000), width: mm(1000), height: mm(1000) },
    },
    { id: openingId("door"), wallId: wall, kind: "door", rect: { offset: mm(3000), width: mm(800), height: mm(2100) }, swing: { side: "left", hinge: "start" } },
  ]),
  zones: byId([
    {
      kind: "wall",
      id: zoneId("radiator"),
      wallId: wall,
      side: "left",
      rect: { offset: mm(0), elevation: mm(0), width: mm(800), height: mm(600) },
    },
  ]),
  pieces: byId([piece(2000, 2200, "right", "existing")]),
};

const check = (p: Piece) => checkPlacement(project, starterCatalog, p);

describe("checkPlacement", () => {
  it("accepts a piece touching a window edge and rejects one 1 mm into it", () => {
    expect(check(piece(600, 1000))).toEqual([]);
    expect(check(piece(601, 1000))).toEqual([{ kind: "overlaps-opening", openingId: "window" }]);
  });

  it("checks openings on both sides of the wall", () => {
    expect(check(piece(3100, 1700, "right"))).toEqual([{ kind: "overlaps-opening", openingId: "door" }]);
  });

  it("checks wall zones only on the same side", () => {
    expect(check(piece(100, 200, "left"))).toEqual([{ kind: "overlaps-zone", zoneId: "radiator" }]);
    expect(check(piece(100, 200, "right"))).toEqual([]);
  });

  it("checks other pieces only on the same side, ignoring itself", () => {
    expect(check(piece(2100, 2100, "right"))).toEqual([{ kind: "overlaps-piece", pieceId: "existing" }]);
    expect(check(piece(2100, 2100, "left"))).toEqual([]);
    expect(check(piece(2100, 2100, "right", "existing"))).toEqual([]);
  });

  it("rejects pieces outside the wall face", () => {
    expect(check(piece(-1, 100, "right"))).toEqual([{ kind: "outside-wall" }]);
    expect(check(piece(3601, 100, "right"))).toEqual([{ kind: "outside-wall" }, { kind: "overlaps-opening", openingId: "door" }]);
    expect(check(piece(2100, 2301))).toEqual([{ kind: "outside-wall" }]);
    expect(check(piece(2100, 2300))).toEqual([]);
  });

  it("keeps a piece inside the face it hangs on at a mitered corner", () => {
    const shelf = lookup(sampleProject.pieces, pieceId("shelf"));
    const at = (side: WallSide, offset: number) =>
      checkPlacement(sampleProject, starterCatalog, { ...shelf, mount: { ...shelf.mount, side, offset: mm(offset) } });
    expect(at("left", 2325)).toEqual([]);
    expect(at("left", 2400)).toEqual([{ kind: "outside-wall" }]);
    expect(at("left", 75)).toEqual([]);
    expect(at("left", 74)).toEqual([{ kind: "outside-wall" }]);
    expect(at("right", 2475)).toEqual([]);
    expect(at("right", 2476)).toEqual([{ kind: "outside-wall" }]);
    expect(at("right", -75)).toEqual([]);
  });

  it("flags a piece that reaches into a wall crossing in T", () => {
    const tee = apply(sampleProject, {
      type: "addWall",
      wallId: wallId("w5"),
      from: { node: nodeId("n2") },
      to: { at: vec2(4000, -1000), nodeId: nodeId("n5") },
      thickness: mm(150),
      height: mm(2600),
    });
    const onW1 = (offset: number): Piece => ({ ...piece(offset, 1000, "right"), mount: { ...piece(offset, 1000, "right").mount, wallId: wallId("w1") } });
    const at = (offset: number) => checkPlacement(tee, starterCatalog, onW1(offset));
    expect(at(3525)).toEqual([]);
    expect(at(3526)).toEqual([{ kind: "outside-wall" }]);
  });

  it("throws on an unknown wall", () => {
    expect(() => check({ ...piece(0, 0), mount: { ...piece(0, 0).mount, wallId: wallId("missing") } })).toThrow();
  });

  it("finds exactly one issue in the sample room: the niche over the window", () => {
    const issues = Object.values(sampleProject.pieces).map((p) => checkPlacement(sampleProject, starterCatalog, p));
    expect(issues).toEqual([[], [{ kind: "overlaps-opening", openingId: "window" }]]);
  });
});

describe("checkOpening", () => {
  const window = lookup(project.openings, openingId("window")) as Extract<Opening, { kind: "window" }>;
  const door = lookup(project.openings, openingId("door")) as Extract<Opening, { kind: "door" }>;
  const sampleDoor = lookup(sampleProject.openings, openingId("door")) as Extract<Opening, { kind: "door" }>;

  it("finds nothing wrong with openings that fit", () => {
    expect(checkOpening(project, window)).toEqual([]);
    expect(checkOpening(project, door)).toEqual([]);
    expect(Object.values(sampleProject.openings).map((o) => checkOpening(sampleProject, o))).toEqual([[], []]);
  });

  it("flags an opening past the end of the wall", () => {
    expect(checkOpening(project, { ...door, rect: { ...door.rect, offset: mm(3200) } })).toEqual([]);
    expect(checkOpening(project, { ...door, rect: { ...door.rect, offset: mm(3201) } })).toEqual([{ kind: "outside-span" }]);
  });

  it("flags an opening within half a thickness of a mitred corner, where its jamb would be crooked", () => {
    expect(checkOpening(sampleProject, { ...sampleDoor, rect: { ...sampleDoor.rect, offset: mm(75) } })).toEqual([]);
    expect(checkOpening(sampleProject, { ...sampleDoor, rect: { ...sampleDoor.rect, offset: mm(74) } })).toEqual([{ kind: "outside-span" }]);
  });

  it("flags an opening a thicker neighbouring wall now reaches, without moving it", () => {
    const thick = apply(sampleProject, { type: "resizeWall", wallId: wallId("w4"), thickness: mm(1000), height: mm(2600) });
    expect(thick.openings[openingId("door")]).toBe(sampleDoor);
    expect(checkOpening(thick, sampleDoor)).toEqual([{ kind: "outside-span" }]);
  });

  it("flags a door or window that rises above the wall", () => {
    expect(checkOpening(project, { ...door, rect: { ...door.rect, height: mm(2600) } })).toEqual([]);
    expect(checkOpening(project, { ...door, rect: { ...door.rect, height: mm(2601) } })).toEqual([{ kind: "taller-than-wall" }]);
    expect(checkOpening(project, { ...window, rect: { ...window.rect, height: mm(1600) } })).toEqual([]);
    expect(checkOpening(project, { ...window, rect: { ...window.rect, height: mm(1601) } })).toEqual([{ kind: "taller-than-wall" }]);
  });

  it("flags an opening over another opening on the same wall, ignoring itself", () => {
    const wide = { ...window, rect: { ...window.rect, width: mm(2001) } };
    expect(checkOpening(project, wide)).toEqual([{ kind: "overlaps-opening", openingId: "door" }]);
    expect(checkOpening({ ...project, openings: { ...project.openings, [window.id]: wide } }, door)).toEqual([
      { kind: "overlaps-opening", openingId: "window" },
    ]);
  });
});
