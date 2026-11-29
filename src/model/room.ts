import { sideSign, wallDirection, wallEnds } from "./geometry";
import type { NodeId, WallId } from "./ids";
import { lookup, type Project, type Wall, type WallSide } from "./project";

type Point = { x: number; y: number };

export function insideSides(project: Pick<Project, "nodes" | "walls">): Record<WallId, WallSide> {
  const sides = {} as Record<WallId, WallSide>;
  for (const component of components(Object.values(project.walls))) {
    const corners = [...new Set(component.flatMap((w) => [w.a, w.b]))].map((id) => lookup(project.nodes, id).at);
    const centre = { x: mean(corners.map((p) => p.x)), y: mean(corners.map((p) => p.y)) };
    const loop = simpleLoop(component);
    for (const wall of component) {
      const { a, b } = wallEnds(project, wall);
      const d = wallDirection(project, wall);
      const probe = (side: WallSide): Point => {
        const out = sideSign(side) * (wall.thickness / 2 + 1);
        return { x: (a.x + b.x) / 2 - d.y * out, y: (a.y + b.y) / 2 + d.x * out };
      };
      const inside = loop === null ? [] : (["left", "right"] as const).filter((side) => enclosed(project, loop, probe(side)));
      sides[wall.id] = inside.length === 1 ? inside[0] : (centre.y - a.y) * d.x - (centre.x - a.x) * d.y >= 0 ? "left" : "right";
    }
  }
  return sides;
}

function components(walls: Wall[]): Wall[][] {
  const seen = new Set<Wall>();
  const result: Wall[][] = [];
  for (const first of walls) {
    if (seen.has(first)) continue;
    seen.add(first);
    const component = [first];
    for (let i = 0; i < component.length; i++) {
      const { a, b } = component[i];
      for (const next of walls) {
        if (!seen.has(next) && [a, b].some((n) => next.a === n || next.b === n)) {
          seen.add(next);
          component.push(next);
        }
      }
    }
    result.push(component);
  }
  return result;
}

// The walls left after trimming dangling chains, when they form one closed loop. A loop with a
// partition across it has nodes of degree three, and parity alone cannot tell its rooms apart.
function simpleLoop(component: Wall[]): Wall[] | null {
  let core = component;
  for (;;) {
    const degree = new Map<NodeId, number>();
    for (const w of core) for (const n of [w.a, w.b]) degree.set(n, (degree.get(n) ?? 0) + 1);
    const trimmed = core.filter((w) => degree.get(w.a)! > 1 && degree.get(w.b)! > 1);
    if (trimmed.length === core.length) return core.length > 0 && [...degree.values()].every((k) => k === 2) ? core : null;
    core = trimmed;
  }
}

function enclosed(project: Pick<Project, "nodes">, loop: Wall[], { x, y }: Point): boolean {
  let inside = false;
  for (const wall of loop) {
    const { a: p, b: q } = wallEnds(project, wall);
    if (p.y > y !== q.y > y && x < p.x + ((y - p.y) * (q.x - p.x)) / (q.y - p.y)) inside = !inside;
  }
  return inside;
}

function mean(values: number[]): number {
  return values.reduce((s, v) => s + v, 0) / values.length;
}
