import { describe, expect, it } from "vitest";
import { sampleProject } from "../model/sample";
import { fitView, panBy, toPlan, viewBox, zoomAt, type PlanView } from "./view";

const size = { width: 600, height: 400 };
const corners = Object.values(sampleProject.nodes).map((n) => n.at);

describe("plan view", () => {
  it("fits the project with a margin, centred", () => {
    const view = fitView(corners, size);
    expect(view.center).toEqual({ x: 2000, y: 1500 });
    const topLeft = toPlan(view, size, { x: 0, y: 0 });
    const bottomRight = toPlan(view, size, { x: size.width, y: size.height });
    expect(topLeft.x).toBeLessThan(0);
    expect(topLeft.y).toBeGreaterThan(3000);
    expect(bottomRight.x).toBeGreaterThan(4000);
    expect(bottomRight.y).toBeLessThan(0);
    expect(Math.min(-topLeft.x - 1000, topLeft.y - 4000)).toBeCloseTo(0);
  });

  it("shows a 10 m area around the origin when empty", () => {
    const view = fitView([], size);
    expect(view.center).toEqual({ x: 0, y: 0 });
    expect(toPlan(view, size, { x: 300, y: 0 }).y).toBeCloseTo(5000);
  });

  it("maps the viewBox corner to the top-left pixel, with y flipped", () => {
    const view: PlanView = { center: { x: 1000, y: 500 }, scale: 0.1 };
    expect(viewBox(view, size)).toBe("-2000 -2500 6000 4000");
    expect(toPlan(view, size, { x: 0, y: 0 })).toEqual({ x: -2000, y: 2500 });
  });

  it("zooms about the cursor, keeping the point under it fixed", () => {
    const view: PlanView = { center: { x: 1000, y: 500 }, scale: 0.1 };
    const pixel = { x: 450, y: 120 };
    const under = toPlan(view, size, pixel);
    const zoomed = zoomAt(view, under, 2);
    expect(zoomed.scale).toBe(0.2);
    const after = toPlan(zoomed, size, pixel);
    expect(after.x).toBeCloseTo(under.x);
    expect(after.y).toBeCloseTo(under.y);
  });

  it("pans so the content follows the pointer", () => {
    const view: PlanView = { center: { x: 1000, y: 500 }, scale: 0.1 };
    const grabbed = toPlan(view, size, { x: 100, y: 100 });
    expect(toPlan(panBy(view, 30, -20), size, { x: 130, y: 80 })).toEqual(grabbed);
  });
});
