import type { Vec2 } from "../model/units";

export type Point = { x: number; y: number };
export type Size = { width: number; height: number };
export type PlanView = { center: Point; scale: number };

const minScale = 0.006;
const maxScale = 2;
const fitPadding = 1000;
const emptyHalfWidth = 5000;

export function fitView(points: Vec2[], size: Size): PlanView {
  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  const [minX, maxX, minY, maxY] =
    points.length === 0
      ? [-emptyHalfWidth, emptyHalfWidth, -emptyHalfWidth, emptyHalfWidth]
      : [Math.min(...xs) - fitPadding, Math.max(...xs) + fitPadding, Math.min(...ys) - fitPadding, Math.max(...ys) + fitPadding];
  const scale = clamp(Math.min(size.width / (maxX - minX), size.height / (maxY - minY)));
  return { center: { x: (minX + maxX) / 2, y: (minY + maxY) / 2 }, scale };
}

export function viewBox(view: PlanView, size: Size): string {
  const width = size.width / view.scale;
  const height = size.height / view.scale;
  return `${view.center.x - width / 2} ${-view.center.y - height / 2} ${width} ${height}`;
}

export function toPlan(view: PlanView, size: Size, screen: Point): Point {
  return {
    x: view.center.x + (screen.x - size.width / 2) / view.scale,
    y: view.center.y - (screen.y - size.height / 2) / view.scale,
  };
}

export function zoomAt(view: PlanView, at: Point, factor: number): PlanView {
  const scale = clamp(view.scale * factor);
  const keep = view.scale / scale;
  return { center: { x: at.x + (view.center.x - at.x) * keep, y: at.y + (view.center.y - at.y) * keep }, scale };
}

export function panBy(view: PlanView, dx: number, dy: number): PlanView {
  return { ...view, center: { x: view.center.x - dx / view.scale, y: view.center.y + dy / view.scale } };
}

function clamp(scale: number): number {
  return Math.min(maxScale, Math.max(minScale, scale));
}
