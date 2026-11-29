import { describe, expect, it } from "vitest";
import { apply, type Command } from "./commands";
import { wallLength } from "./geometry";
import { nodeId, openingId, pieceId, wallId, zoneId } from "./ids";
import type { Opening, Project, Zone } from "./project";
import { sampleProject } from "./sample";
import { mm, vec2 } from "./units";

const empty: Project = { version: 1, nodes: {}, walls: {}, openings: {}, zones: {}, pieces: {} };
const size = { thickness: mm(150), height: mm(2600) };
const run = (project: Project, ...commands: Command[]) => commands.reduce(apply, project);

describe("apply", () => {
  it("shares a reused node, so moving it changes both walls", () => {
    const b = nodeId("b");
    const project = run(
      empty,
      { type: "addWall", wallId: wallId("w1"), from: { at: vec2(0, 0), nodeId: nodeId("a") }, to: { at: vec2(3000, 0), nodeId: b }, ...size },
      { type: "addWall", wallId: wallId("w2"), from: { node: b }, to: { at: vec2(3000, 4000), nodeId: nodeId("c") }, ...size },
      { type: "moveNode", nodeId: b, to: vec2(0, 4000) },
    );
    expect(Object.keys(project.nodes)).toHaveLength(3);
    expect(wallLength(project, project.walls[wallId("w1")])).toBe(4000);
    expect(wallLength(project, project.walls[wallId("w2")])).toBe(3000);
  });

  it("does not mutate the input project", () => {
    const before = structuredClone(sampleProject);
    run(
      sampleProject,
      { type: "moveNode", nodeId: nodeId("n1"), to: vec2(-500, 0) },
      { type: "movePiece", pieceId: pieceId("shelf"), mount: { ...sampleProject.pieces[pieceId("shelf")].mount, offset: mm(0) } },
      { type: "deleteWall", wallId: wallId("w3") },
    );
    expect(sampleProject).toEqual(before);
  });

  it("deleting a wall removes what sits on it and nodes no other wall uses", () => {
    const floor: Zone = { kind: "floor", id: zoneId("rug"), polygon: [vec2(0, 0), vec2(1000, 0), vec2(0, 1000)] };
    const withRug = apply(sampleProject, { type: "addZone", zone: floor });

    const noW3 = apply(withRug, { type: "deleteWall", wallId: wallId("w3") });
    expect(Object.keys(noW3.walls)).toEqual(["w1", "w2", "w4"]);
    expect(Object.keys(noW3.nodes)).toEqual(["n1", "n2", "n3", "n4"]);
    expect(Object.keys(noW3.openings)).toEqual(["door"]);
    expect(Object.keys(noW3.pieces)).toEqual(["shelf"]);

    const noW2 = apply(noW3, { type: "deleteWall", wallId: wallId("w2") });
    expect(Object.keys(noW2.nodes)).toEqual(["n1", "n2", "n4"]);
    expect(Object.keys(noW2.zones)).toEqual(["rug"]);
  });

  it("returns the same project when nothing changes", () => {
    const shelf = sampleProject.pieces[pieceId("shelf")];
    expect(apply(sampleProject, { type: "moveNode", nodeId: nodeId("n1"), to: vec2(0, 0) })).toBe(sampleProject);
    expect(apply(sampleProject, { type: "movePiece", pieceId: shelf.id, mount: { ...shelf.mount } })).toBe(sampleProject);
    const w2 = sampleProject.walls[wallId("w2")];
    expect(apply(sampleProject, { type: "resizeWall", wallId: w2.id, thickness: w2.thickness, height: w2.height })).toBe(sampleProject);
    const door = sampleProject.openings[openingId("door")] as Extract<Opening, { kind: "door" }>;
    expect(apply(sampleProject, { type: "updateOpening", opening: { ...door, rect: { ...door.rect }, swing: { ...door.swing } } })).toBe(sampleProject);
    const radiator = sampleProject.zones[zoneId("radiator")];
    expect(apply(sampleProject, { type: "updateZone", zone: structuredClone(radiator) })).toBe(sampleProject);
  });

  it("resizes a wall and replaces an opening or a zone by id", () => {
    const window = sampleProject.openings[openingId("window")] as Extract<Opening, { kind: "window" }>;
    const radiator = sampleProject.zones[zoneId("radiator")] as Extract<Zone, { kind: "wall" }>;
    const project = run(
      sampleProject,
      { type: "resizeWall", wallId: wallId("w2"), thickness: mm(200), height: mm(2800) },
      { type: "updateOpening", opening: { ...window, rect: { ...window.rect, elevation: mm(900) } } },
      { type: "updateZone", zone: { ...radiator, side: "right", rect: { ...radiator.rect, width: mm(800) } } },
    );
    expect(project.walls[wallId("w2")]).toEqual({ ...sampleProject.walls[wallId("w2")], thickness: 200, height: 2800 });
    expect(project.openings[openingId("window")].rect).toEqual({ ...window.rect, elevation: 900 });
    expect(project.zones[zoneId("radiator")]).toEqual({ ...radiator, side: "right", rect: { ...radiator.rect, width: 800 } });
  });

  it("changes only where a door swings", () => {
    const door = sampleProject.openings[openingId("door")] as Extract<Opening, { kind: "door" }>;
    const swung = apply(sampleProject, { type: "updateOpening", opening: { ...door, swing: { side: "right", hinge: "end" } } });
    expect(swung).not.toBe(sampleProject);
    expect(swung.openings[openingId("door")]).toEqual({ ...door, swing: { side: "right", hinge: "end" } });
  });

  it("accepts a piece placement that only has placement warnings", () => {
    const mount = { wallId: wallId("w3"), side: "left", offset: mm(1500), elevation: mm(1000) } as const;
    const project = apply(sampleProject, { type: "placePiece", piece: { id: pieceId("p"), typeId: sampleProject.pieces[pieceId("niche")].typeId, mount } });
    expect(project.pieces[pieceId("p")].mount).toEqual(mount);
  });

  it.each<[string, Command]>([
    ["an unknown node", { type: "moveNode", nodeId: nodeId("missing"), to: vec2(1, 1) }],
    ["a taken wall id", { type: "addWall", wallId: wallId("w1"), from: { node: nodeId("n1") }, to: { node: nodeId("n3") }, ...size }],
    ["a taken node id", { type: "addWall", wallId: wallId("w5"), from: { node: nodeId("n1") }, to: { at: vec2(9, 9), nodeId: nodeId("n2") }, ...size }],
    ["a wall from a node to itself", { type: "addWall", wallId: wallId("w5"), from: { node: nodeId("n1") }, to: { node: nodeId("n1") }, ...size }],
    ["a wall between two equal points", { type: "addWall", wallId: wallId("w5"), from: { node: nodeId("n1") }, to: { at: vec2(0, 0), nodeId: nodeId("n5") }, ...size }],
    ["a move that collapses a wall", { type: "moveNode", nodeId: nodeId("n2"), to: vec2(0, 0) }],
    ["a piece on an unknown wall", { type: "placePiece", piece: { ...sampleProject.pieces[pieceId("shelf")], id: pieceId("p"), mount: { ...sampleProject.pieces[pieceId("shelf")].mount, wallId: wallId("missing") } } }],
    ["a taken opening id", { type: "addOpening", opening: sampleProject.openings[openingId("door")] }],
    ["deleting an unknown piece", { type: "deletePiece", pieceId: pieceId("missing") }],
    ["resizing an unknown wall", { type: "resizeWall", wallId: wallId("missing"), ...size }],
    ["updating an unknown opening", { type: "updateOpening", opening: { ...sampleProject.openings[openingId("door")], id: openingId("missing") } }],
    ["moving an opening to another wall", { type: "updateOpening", opening: { ...sampleProject.openings[openingId("door")], wallId: wallId("w2") } }],
    ["updating an unknown zone", { type: "updateZone", zone: { ...sampleProject.zones[zoneId("radiator")], id: zoneId("missing") } }],
    ["moving a zone to another wall", { type: "updateZone", zone: { ...sampleProject.zones[zoneId("radiator")], wallId: wallId("w1") } as Zone }],
    ["turning a wall zone into a floor zone", { type: "updateZone", zone: { kind: "floor", id: zoneId("radiator"), polygon: [vec2(0, 0), vec2(1, 0), vec2(0, 1)] } }],
  ])("throws on %s", (_, command) => {
    expect(() => apply(sampleProject, command)).toThrow();
  });
});
