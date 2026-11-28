import { describe, expect, it } from "vitest";
import { mm } from "./units";

describe("mm", () => {
  it("accepts integers, including zero and negatives", () => {
    expect(mm(1200)).toBe(1200);
    expect(mm(-5)).toBe(-5);
  });

  it.each([1.5, Number.NaN, Number.POSITIVE_INFINITY])("rejects %s", (n) => {
    expect(() => mm(n)).toThrow(RangeError);
  });
});
