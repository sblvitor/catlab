import { describe, expect, it } from "vitest";
import { nichoId, ponteId, prateleiraId, starterCatalog } from "../model/catalog";
import { apply, type Command } from "../model/commands";
import { nodeId, pieceId, wallId } from "../model/ids";
import type { Project } from "../model/project";
import { sampleProject } from "../model/sample";
import { mm, vec2 } from "../model/units";
import { addPieceCommand } from "./addPiece";

const p = pieceId("p1");
const mountOf = (command: Command) => (command.type === "placePiece" ? command.piece.mount : null);

describe("addPieceCommand", () => {
  it("centres the piece on the room-facing face, 1200 mm up", () => {
    const command = addPieceCommand(sampleProject, starterCatalog, prateleiraId, wallId("w4"), p);
    expect(command).toEqual({
      type: "placePiece",
      piece: { id: p, typeId: prateleiraId, mount: { wallId: wallId("w4"), side: "left", offset: 1200, elevation: 1200 } },
    });
    expect(Object.keys(apply(sampleProject, command).pieces)).toContain("p1");
  });

  it("faces the room when the walls run clockwise", () => {
    const clockwise: Project = {
      ...sampleProject,
      nodes: { ...sampleProject.nodes, [nodeId("n2")]: { id: nodeId("n2"), at: vec2(0, 3000) }, [nodeId("n4")]: { id: nodeId("n4"), at: vec2(4000, 0) } },
    };
    expect(mountOf(addPieceCommand(clockwise, starterCatalog, nichoId, wallId("w1"), p))?.side).toBe("right");
  });

  it("centres the piece on the part of the face clear of a wall crossing in T", () => {
    const tee = apply(sampleProject, {
      type: "addWall",
      wallId: wallId("w5"),
      from: { node: nodeId("n2") },
      to: { at: vec2(4000, 1000), nodeId: nodeId("n5") },
      thickness: mm(150),
      height: mm(2600),
    });
    expect(mountOf(addPieceCommand(tee, starterCatalog, prateleiraId, wallId("w1"), p))?.offset).toBe((75 + 3925 - 600) / 2);
  });

  it("faces the inside of an L room, where the centre of its corners falls outside", () => {
    const size = { thickness: mm(150), height: mm(2600) };
    const corners = [vec2(4000, 0), vec2(4000, 1000), vec2(1000, 1000), vec2(1000, 4000), vec2(0, 4000)];
    const empty: Project = { version: 1, nodes: {}, walls: {}, openings: {}, zones: {}, pieces: {} };
    const commands: Command[] = [
      ...corners.map((at, i): Command => ({
        type: "addWall",
        wallId: wallId(`w${i + 1}`),
        from: i === 0 ? { at: vec2(0, 0), nodeId: nodeId("n0") } : { node: nodeId(`n${i}`) },
        to: { at, nodeId: nodeId(`n${i + 1}`) },
        ...size,
      })),
      { type: "addWall", wallId: wallId("w6"), from: { node: nodeId("n5") }, to: { node: nodeId("n0") }, ...size },
    ];
    const l = commands.reduce(apply, empty);
    expect(mountOf(addPieceCommand(l, starterCatalog, nichoId, wallId("w3"), p))?.side).toBe("left");
    expect(mountOf(addPieceCommand(l, starterCatalog, nichoId, wallId("w4"), p))?.side).toBe("left");
  });

  it("clamps a piece that does not fit into the wall", () => {
    const short: Project = {
      version: 1,
      nodes: { [nodeId("a")]: { id: nodeId("a"), at: vec2(0, 0) }, [nodeId("b")]: { id: nodeId("b"), at: vec2(800, 0) } },
      walls: { [wallId("w")]: { id: wallId("w"), a: nodeId("a"), b: nodeId("b"), thickness: mm(150), height: mm(1000) } },
      openings: {},
      zones: {},
      pieces: {},
    };
    expect(mountOf(addPieceCommand(short, starterCatalog, ponteId, wallId("w"), p))).toEqual({ wallId: "w", side: "left", offset: 0, elevation: 960 });
  });
});
