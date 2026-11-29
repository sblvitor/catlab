import { nichoId, prateleiraId } from "./catalog";
import { byId, nodeId, openingId, pieceId, wallId, zoneId, type NodeId } from "./ids";
import type { Project, Wall } from "./project";
import { mm, vec2 } from "./units";

const n = [nodeId("n1"), nodeId("n2"), nodeId("n3"), nodeId("n4")] as const;

function wall(id: string, a: NodeId, b: NodeId): Wall {
  return { id: wallId(id), a, b, thickness: mm(150), height: mm(2600) };
}

// Nodes run counter-clockwise with y up, so the room interior is on each wall's left side.
export const sampleProject: Project = {
  version: 1,
  nodes: byId([
    { id: n[0], at: vec2(0, 0) },
    { id: n[1], at: vec2(4000, 0) },
    { id: n[2], at: vec2(4000, 3000) },
    { id: n[3], at: vec2(0, 3000) },
  ]),
  walls: byId([wall("w1", n[0], n[1]), wall("w2", n[1], n[2]), wall("w3", n[2], n[3]), wall("w4", n[3], n[0])]),
  openings: byId([
    {
      id: openingId("door"),
      wallId: wallId("w1"),
      kind: "door",
      rect: { offset: mm(400), width: mm(800), height: mm(2100) },
      swing: { side: "left", hinge: "start" },
    },
    {
      id: openingId("window"),
      wallId: wallId("w3"),
      kind: "window",
      rect: { offset: mm(1500), elevation: mm(1000), width: mm(1200), height: mm(1200) },
    },
  ]),
  zones: byId([
    {
      kind: "wall",
      id: zoneId("radiator"),
      wallId: wallId("w2"),
      side: "left",
      rect: { offset: mm(1000), elevation: mm(100), width: mm(1000), height: mm(600) },
    },
  ]),
  pieces: byId([
    { id: pieceId("shelf"), typeId: prateleiraId, mount: { wallId: wallId("w4"), side: "left", offset: mm(1000), elevation: mm(1200) } },
    { id: pieceId("niche"), typeId: nichoId, mount: { wallId: wallId("w3"), side: "left", offset: mm(2500), elevation: mm(1800) } },
  ]),
};
