import { describe, expect, it } from "vitest";
import { nodeId } from "../model/ids";
import { sampleProject } from "../model/sample";
import { mm, vec2 } from "../model/units";
import { snapPoint, type SnapInput } from "./snap";

const snap = (x: number, y: number, rest: Partial<SnapInput> = {}) =>
  snapPoint({ cursor: { x, y }, nodes: sampleProject.nodes, anchor: null, tolerance: 100, grid: mm(100), ...rest });

describe("snapPoint", () => {
  it("lands exactly on a corner within tolerance", () => {
    expect(snap(4060, -70)).toEqual({ kind: "node", at: vec2(4000, 0), node: nodeId("n2") });
  });

  it("picks the nearest corner when two are in reach", () => {
    const nodes = { a: { id: nodeId("a"), at: vec2(0, 0) }, b: { id: nodeId("b"), at: vec2(150, 0) } };
    expect(snap(90, 0, { nodes, tolerance: 200 })).toMatchObject({ kind: "node", node: "b" });
  });

  it("prefers a corner over the axis through the anchor", () => {
    expect(snap(3960, 40, { anchor: vec2(6000, 0) })).toMatchObject({ kind: "node", node: "n2" });
  });

  it("rounds a free point to the grid in whole millimetres", () => {
    expect(snap(6234.7, 1951.2)).toEqual({ kind: "grid", at: vec2(6200, 2000), axis: null });
  });

  it("never returns negative zero", () => {
    const { at } = snap(-20, -30, { nodes: {} });
    expect(Object.is(at.x, 0) && Object.is(at.y, 0)).toBe(true);
  });

  it("locks to the horizontal line through the anchor and keeps the anchor's off-grid y", () => {
    expect(snap(8130, 3070, { anchor: vec2(6000, 3015) })).toEqual({ kind: "grid", at: vec2(8100, 3015), axis: "horizontal" });
  });

  it("locks to the vertical line through the anchor", () => {
    expect(snap(10060, 1840, { anchor: vec2(10000, 0) })).toEqual({ kind: "grid", at: vec2(10000, 1800), axis: "vertical" });
  });

  it("picks the closer line when both are in reach", () => {
    expect(snap(6080, 30, { anchor: vec2(6000, 0) })).toMatchObject({ axis: "horizontal" });
    expect(snap(6030, 80, { anchor: vec2(6000, 0) })).toMatchObject({ axis: "vertical" });
  });

  it("does not lock outside the tolerance", () => {
    expect(snap(8130, 1270, { anchor: vec2(6000, 0) })).toEqual({ kind: "grid", at: vec2(8100, 1300), axis: null });
  });
});
