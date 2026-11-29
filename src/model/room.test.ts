import { describe, expect, it } from "vitest";
import { apply, type Command } from "./commands";
import { nodeId, wallId, type WallId } from "./ids";
import type { Project, WallSide } from "./project";
import { insideSides } from "./room";
import { sampleProject } from "./sample";
import { mm, vec2 } from "./units";

const size = { thickness: mm(150), height: mm(2600) };

function chain(points: [number, number][], closed: boolean): Project {
  const empty: Project = { version: 1, nodes: {}, walls: {}, openings: {}, zones: {}, pieces: {} };
  const commands: Command[] = points.slice(1).map(([x, y], i) => ({
    type: "addWall",
    wallId: wallId(`w${i + 1}`),
    from: i === 0 ? { at: vec2(...points[0]), nodeId: nodeId("n1") } : { node: nodeId(`n${i + 1}`) },
    to: { at: vec2(x, y), nodeId: nodeId(`n${i + 2}`) },
    ...size,
  }));
  if (closed) {
    const k = points.length;
    commands.push({ type: "addWall", wallId: wallId(`w${k}`), from: { node: nodeId(`n${k}`) }, to: { node: nodeId("n1") }, ...size });
  }
  return commands.reduce(apply, empty);
}

const sides = (project: Project) => Object.values<WallSide>(insideSides(project));

describe("insideSides", () => {
  it("is the left side of every wall of a counter-clockwise room", () => {
    expect(sides(sampleProject)).toEqual(["left", "left", "left", "left"]);
  });

  it("is the right side of every wall of a clockwise room", () => {
    expect(sides(chain([[0, 0], [0, 3000], [4000, 3000], [4000, 0]], true))).toEqual(["right", "right", "right", "right"]);
  });

  it("finds the inside of an L room, where the centre of its corners falls outside", () => {
    const l = chain([[0, 0], [4000, 0], [4000, 1000], [1000, 1000], [1000, 4000], [0, 4000]], true);
    expect(sides(l)).toEqual(["left", "left", "left", "left", "left", "left"]);
  });

  it("faces the centre of the corners along an open chain", () => {
    const open = chain([[0, 0], [4000, 0], [4000, 3000]], false);
    expect(insideSides(open)).toEqual({ w1: "left", w2: "left" });
  });

  it("faces the centre of the corners in a room split by a partition, where parity would flip the outer walls", () => {
    const halves = apply(chain([[0, 0], [2000, 0], [4000, 0], [4000, 3000], [2000, 3000], [0, 3000]], true), {
      type: "addWall",
      wallId: wallId("partition"),
      from: { node: nodeId("n2") },
      to: { node: nodeId("n5") },
      ...size,
    });
    expect(sides(halves)).toEqual(["left", "left", "left", "left", "left", "left", "left"]);
  });

  it("judges each room on its own, and a wall hanging off a room by the centre", () => {
    const second: Command[] = [
      { type: "addWall", wallId: wallId("w5"), from: { at: vec2(10000, 0), nodeId: nodeId("a") }, to: { at: vec2(6000, 0), nodeId: nodeId("b") }, ...size },
      { type: "addWall", wallId: wallId("w6"), from: { node: nodeId("b") }, to: { at: vec2(6000, 2000), nodeId: nodeId("c") }, ...size },
      { type: "addWall", wallId: wallId("w7"), from: { node: nodeId("c") }, to: { node: nodeId("a") }, ...size },
      { type: "addWall", wallId: wallId("stub"), from: { node: nodeId("n2") }, to: { at: vec2(5000, 0), nodeId: nodeId("d") }, ...size },
    ];
    const both = insideSides(second.reduce(apply, sampleProject));
    expect([both[wallId("w1")], both[wallId("w5")], both[wallId("w6")], both[wallId("w7")]]).toEqual(["left", "right", "right", "right"]);
    expect(both["stub" as WallId]).toBe("left");
  });
});
