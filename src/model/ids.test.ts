import { describe, expect, it } from "vitest";
import { freshIds } from "./ids";
import { sampleProject } from "./sample";

describe("freshIds", () => {
  it("picks the smallest free numbers for the prefix", () => {
    expect(freshIds(sampleProject.nodes, "n", 2)).toEqual(["n5", "n6"]);
    expect(freshIds(sampleProject.walls, "w", 1)).toEqual(["w5"]);
  });

  it("fills gaps left by removed ids", () => {
    expect(freshIds({ n1: 0, n3: 0 }, "n", 3)).toEqual(["n2", "n4", "n5"]);
  });

  it("starts at 1 in an empty record", () => {
    expect(freshIds({}, "w", 1)).toEqual(["w1"]);
  });
});
