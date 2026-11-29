import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import type { Command } from "../model/commands";
import { wallEnds } from "../model/geometry";
import type { Node, Project } from "../model/project";
import { mm } from "../model/units";
import { dimension, roomCentres, wallFootprint, type Dimension, type Segment } from "./drawing";
import { snapPoint, type Snap } from "./snap";
import { fitView, panBy, toPlan, viewBox, zoomAt, type PlanView as View, type Point, type Size } from "./view";
import { liveTool, typedEnd, wallToolStep, type WallTool, type WallToolEvent } from "./wallTool";

const grid = mm(100);
const px = { snap: 10, stroke: 1, dimOffset: 26, dimStart: 4, tick: 4, textGap: 8, font: 11, marker: 5, minGrid: 6 };
const colors = { minor: "#ebebe7", major: "#d2d2cc", wall: "#3a3a38", dimension: "#5a5a56", preview: "#2563eb", snap: "#e8590c" };

type Pan = { pointerId: number; last: Point };

export function PlanView({ project, execute }: { project: Project; execute: (command: Command) => void }) {
  const svg = useRef<SVGSVGElement>(null);
  const [initialNodes] = useState(project.nodes);
  const [size, setSize] = useState<Size | null>(null);
  const [view, setView] = useState<View | null>(null);
  const [cursor, setCursor] = useState<Point | null>(null);
  const [pan, setPan] = useState<Pan | null>(null);
  const [storedTool, setTool] = useState<WallTool>({ mode: "idle" });
  const tool = liveTool(project, storedTool);

  useEffect(() => {
    const element = svg.current;
    if (element === null) return;
    const observer = new ResizeObserver(([entry]) => {
      const next = { width: entry.contentRect.width, height: entry.contentRect.height };
      if (next.width === 0 || next.height === 0) return;
      setSize(next);
      setView((current) => current ?? fitView(Object.values<Node>(initialNodes).map((n) => n.at), next));
    });
    observer.observe(element);
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      const rect = element.getBoundingClientRect();
      const screen = { x: event.clientX - rect.left, y: event.clientY - rect.top };
      const factor = Math.exp(-event.deltaY * 0.0015);
      setView((current) => current && zoomAt(current, toPlan(current, rect, screen), factor));
    };
    element.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      observer.disconnect();
      element.removeEventListener("wheel", onWheel);
    };
  }, [initialNodes]);

  const anchor = tool.mode === "drawing" ? tool.start.at : null;
  const snapAt = (point: Point, scale: number): Snap =>
    snapPoint({ cursor: point, nodes: project.nodes, anchor, tolerance: px.snap / scale, grid });
  const send = (event: WallToolEvent) => {
    const step = wallToolStep(project, tool, event);
    setTool(step.tool);
    if (step.command !== null) execute(step.command);
  };

  const planPoint = (event: PointerEvent): Point | null => {
    if (view === null || size === null) return null;
    const rect = event.currentTarget.getBoundingClientRect();
    return toPlan(view, size, { x: event.clientX - rect.left, y: event.clientY - rect.top });
  };
  const onPointerDown = (event: PointerEvent<SVGSVGElement>) => {
    event.currentTarget.parentElement?.focus();
    const point = planPoint(event);
    if (point === null || view === null) return;
    if (event.button === 0) {
      setCursor(point);
      send({ type: "click", at: snapAt(point, view.scale) });
    } else if (event.button === 1 || event.button === 2) {
      event.preventDefault();
      event.currentTarget.setPointerCapture(event.pointerId);
      setPan({ pointerId: event.pointerId, last: { x: event.clientX, y: event.clientY } });
    }
  };
  const onPointerMove = (event: PointerEvent<SVGSVGElement>) => {
    if (pan !== null && pan.pointerId === event.pointerId) {
      const dx = event.clientX - pan.last.x;
      const dy = event.clientY - pan.last.y;
      setView((current) => current && panBy(current, dx, dy));
      setPan({ ...pan, last: { x: event.clientX, y: event.clientY } });
      return;
    }
    setCursor(planPoint(event));
  };
  const endPan = (event: PointerEvent<SVGSVGElement>) => {
    if (pan === null || pan.pointerId !== event.pointerId) return;
    event.currentTarget.releasePointerCapture(event.pointerId);
    setPan(null);
  };

  const snap = cursor !== null && view !== null ? snapAt(cursor, view.scale) : null;
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.key === "Escape") send({ type: "cancel" });
    else if (tool.mode === "idle") return;
    else if (/^[0-9]$/.test(event.key)) send({ type: "typeLength", text: tool.typed + event.key });
    else if (event.key === "Backspace") send({ type: "typeLength", text: tool.typed.slice(0, -1) });
    else if (event.key === "Enter" && snap !== null) send({ type: "commitLength", toward: snap.at });
    else return;
    event.preventDefault();
  };

  return (
    <div
      tabIndex={0}
      role="application"
      aria-label="Planta 2D"
      className="flex h-full min-h-0 flex-col bg-[#f7f7f5] outline-none focus:ring-2 focus:ring-blue-500 focus:ring-inset"
      onKeyDown={onKeyDown}
    >
      <svg
        ref={svg}
        aria-label="Planta"
        className="min-h-0 flex-1 cursor-crosshair touch-none select-none"
        viewBox={view !== null && size !== null ? viewBox(view, size) : undefined}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endPan}
        onPointerCancel={endPan}
        onContextMenu={(event) => event.preventDefault()}
      >
        {view !== null && size !== null && (
          <PlanDrawing project={project} view={view} size={size} tool={tool} snap={snap} />
        )}
      </svg>
      <p aria-live="polite" className="border-t border-neutral-300 bg-white px-3 py-1.5 text-sm text-neutral-700">
        {hint(tool)}
      </p>
    </div>
  );
}

function hint(tool: WallTool): string {
  if (tool.mode === "idle") return "Clique para começar uma parede";
  if (tool.typed === "") return "Clique o próximo canto ou digite o comprimento (mm) · Esc encerra";
  return `Comprimento: ${tool.typed} mm · Enter confirma · Esc encerra`;
}

const sy = (y: number) => -y;
const points = (ps: Point[]) => ps.map((p) => `${p.x},${sy(p.y)}`).join(" ");
const path = (segments: Segment[]) => segments.map(([p, q]) => `M${p.x} ${sy(p.y)}L${q.x} ${sy(q.y)}`).join("");

function PlanDrawing({ project, view, size, tool, snap }: { project: Project; view: View; size: Size; tool: WallTool; snap: Snap | null }) {
  const unit = 1 / view.scale;
  const centres = roomCentres(project);
  const dimensionStyle = (thickness: number) => ({
    start: thickness / 2 + px.dimStart * unit,
    offset: thickness / 2 + px.dimOffset * unit,
    tick: px.tick * unit,
    textGap: px.textGap * unit,
  });

  const preview = (() => {
    if (tool.mode !== "drawing" || snap === null) return null;
    const start = tool.start.at;
    const end = tool.typed === "" ? snap.at : (typedEnd(start, snap.at, tool.typed) ?? snap.at);
    if (start.x === end.x && start.y === end.y) return { start, end, dim: null };
    const centre = (tool.start.kind === "node" && centres.get(tool.start.node)) || start;
    const dim = dimension(start, end, centre, dimensionStyle(0));
    return { start, end, dim: tool.typed === "" ? dim : { ...dim, label: tool.typed } };
  })();

  return (
    <>
      <Grid view={view} size={size} />
      <g fill={colors.wall} stroke={colors.wall} strokeWidth={px.stroke * unit} strokeLinejoin="round">
        {Object.values(project.walls).map((wall) => {
          const { a, b } = wallEnds(project, wall);
          return (
            <polygon
              key={wall.id}
              data-wall-id={wall.id}
              data-from={`${a.x},${a.y}`}
              data-to={`${b.x},${b.y}`}
              points={points(wallFootprint(project, wall))}
            />
          );
        })}
      </g>
      <g stroke={colors.dimension} fill={colors.dimension} strokeWidth={px.stroke * unit} fontSize={px.font * unit}>
        {Object.values(project.walls).map((wall) => {
          const { a, b } = wallEnds(project, wall);
          const centre = centres.get(wall.a) ?? a;
          return <DimensionMark key={wall.id} id={wall.id} dim={dimension(a, b, centre, dimensionStyle(wall.thickness))} />;
        })}
      </g>
      {snap !== null && <SnapMarker snap={snap} anchor={tool.mode === "drawing" ? tool.start.at : null} view={view} size={size} />}
      {preview !== null && (
        <g stroke={colors.preview} fill={colors.preview} strokeWidth={px.stroke * unit} fontSize={px.font * unit}>
          <line
            x1={preview.start.x}
            y1={sy(preview.start.y)}
            x2={preview.end.x}
            y2={sy(preview.end.y)}
            strokeWidth={1.5 * unit}
            strokeDasharray={`${6 * unit} ${4 * unit}`}
          />
          {preview.dim !== null && <DimensionMark id="preview" dim={preview.dim} />}
        </g>
      )}
    </>
  );
}

function DimensionMark({ id, dim }: { id: string; dim: Dimension }) {
  const { at, angle } = dim.text;
  return (
    <g>
      <path d={path([dim.line, ...dim.extensions, ...dim.ticks])} fill="none" />
      <text
        data-dimension-for={id}
        x={at.x}
        y={sy(at.y)}
        transform={`rotate(${angle} ${at.x} ${sy(at.y)})`}
        textAnchor="middle"
        dominantBaseline="middle"
        stroke="none"
      >
        {dim.label}
      </text>
    </g>
  );
}

function SnapMarker({ snap, anchor, view, size }: { snap: Snap; anchor: Point | null; view: View; size: Size }) {
  const unit = 1 / view.scale;
  const r = px.marker * unit;
  const { x, y } = snap.at;
  const topLeft = toPlan(view, size, { x: 0, y: 0 });
  const bottomRight = toPlan(view, size, { x: size.width, y: size.height });
  return (
    <g stroke={colors.snap} fill="none" strokeWidth={1.5 * unit}>
      {snap.kind === "grid" && snap.axis !== null && anchor !== null && (
        <line
          x1={snap.axis === "horizontal" ? topLeft.x : anchor.x}
          y1={sy(snap.axis === "horizontal" ? anchor.y : topLeft.y)}
          x2={snap.axis === "horizontal" ? bottomRight.x : anchor.x}
          y2={sy(snap.axis === "horizontal" ? anchor.y : bottomRight.y)}
          strokeWidth={unit}
          strokeDasharray={`${1.5 * unit} ${3 * unit}`}
        />
      )}
      {snap.kind === "node" ? (
        <rect x={x - r} y={sy(y) - r} width={2 * r} height={2 * r} />
      ) : (
        <path d={path([[{ x: x - r, y }, { x: x + r, y }], [{ x, y: y - r }, { x, y: y + r }]])} />
      )}
    </g>
  );
}

function Grid({ view, size }: { view: View; size: Size }) {
  const topLeft = toPlan(view, size, { x: 0, y: 0 });
  const bottomRight = toPlan(view, size, { x: size.width, y: size.height });
  const lines = (step: number) => {
    if (step * view.scale < px.minGrid) return "";
    const segments: Segment[] = [];
    for (let x = Math.ceil(topLeft.x / step) * step; x <= bottomRight.x; x += step) {
      segments.push([{ x, y: topLeft.y }, { x, y: bottomRight.y }]);
    }
    for (let y = Math.ceil(bottomRight.y / step) * step; y <= topLeft.y; y += step) {
      segments.push([{ x: topLeft.x, y }, { x: bottomRight.x, y }]);
    }
    return path(segments);
  };
  const strokeWidth = 1 / view.scale;
  return (
    <g fill="none" strokeWidth={strokeWidth}>
      <path d={lines(grid)} stroke={colors.minor} />
      <path d={lines(1000)} stroke={colors.major} />
    </g>
  );
}
