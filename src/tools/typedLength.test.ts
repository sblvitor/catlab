import { describe, expect, it } from "vitest";
import { typedMm, typeKey } from "./typedLength";

describe("typedMm", () => {
  it("reads whole millimetres", () => {
    expect(typedMm("1200")).toBe(1200);
  });

  it("accepts a comma or a point as the decimal mark and rounds to whole millimetres", () => {
    expect(typedMm("1234,5")).toBe(1235);
    expect(typedMm("1234.4")).toBe(1234);
    expect(typedMm("12,")).toBe(12);
  });

  it("refuses text that is not a positive length", () => {
    for (const text of ["", "0", "0,4", ",5", "1,2,3", "1.2,3", "-5", "1e3", "abc", "9".repeat(400)]) expect(typedMm(text)).toBeNull();
  });
});

describe("typeKey", () => {
  it("appends digits and one decimal mark after the first digit", () => {
    expect(typeKey("", "1")).toBe("1");
    expect(typeKey("12", ",")).toBe("12,");
    expect(typeKey("12,", "5")).toBe("12,5");
    expect(typeKey("12", ".")).toBe("12.");
  });

  it("ignores a leading zero or mark, a second mark and other keys", () => {
    expect(typeKey("", "0")).toBeNull();
    expect(typeKey("", ",")).toBeNull();
    expect(typeKey("12,5", ".")).toBeNull();
    expect(typeKey("12", "a")).toBeNull();
    expect(typeKey("12", "Enter")).toBeNull();
  });
});
