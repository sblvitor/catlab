import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { apply, type Command } from "../model/commands";
import { oppositeSide, wallEnds } from "../model/geometry";
import { lookup, type Node, type Opening, type Project, type Wall, type WallRect, type WallSide } from "../model/project";
import { insideSides } from "../model/room";
import { mm } from "../model/units";
import { alongWall, dimension, openingSymbol, wallFootprint, zoneStrip, type Dimension, type Segment } from "./drawing";
import type { Selection } from "../shell/selection";
import { placeCommand, placedItem, placement, presets, wallAt, wallIdle, type Placeable, type Placement, type PlacementProblem, type PlanTool } from "../tools/placeTool";
import { snapPoint, type Point, type Snap } from "../tools/snap";
import { typeKey } from "../tools/typedLength";
import { fitView, panBy, toPlan, viewBox, zoomAt, type PlanView as View, type Size } from "./view";
import { liveTool, typedEnd, wallToolStep, type WallTool, type WallToolEvent } from "../tools/wallTool";

const grid = mm(100);
const px = {
  snap: 10,
  stroke: 1,
  dimOffset: 26,
  previewDimOffset: 48,
  dimStart: 4,
  tick: 4,
  textGap: 8,
  font: 11,
  marker: 5,
  minGrid: 6,
  zoneDepth: 5,
};
const colors = {
  background: "#f7f7f5",
  minor: "#ebebe7",
  major: "#d2d2cc",
  wall: "#3a3a38",
  dimension: "#5a5a56",
  preview: "#2563eb",
  problem: "#dc2626",
  snap: "#e8590c",
  zone: "#e0403a",
};

type Pan = { pointerId: number; last: Point };

type Props = {
  project: Project;
  execute: (command: Command) => void;
  tool: PlanTool;
  onToolChange: (tool: PlanTool) => void;
  selection: Selection;
};

export function PlanView({ project, execute, tool: storedTool, onToolChange: setTool, selection }: Props) {
  const svg = useRef<SVGSVGElement>(null);
  const app = useRef<HTMLDivElement>(null);
  const [initialNodes] = useState(project.nodes);
  const [size, setSize] = useState<Size | null>(null);
  const [view, setView] = useState<View | null>(null);
  const [cursor, setCursor] = useState<Point | null>(null);
  const [pan, setPan] = useState<Pan | null>(null);
  const tool: PlanTool = storedTool.kind === "wall" ? { kind: "wall", wall: liveTool(project, storedTool.wall) } : storedTool;
  const wallTool = tool.kind === "wall" ? tool.wall : null;
  const toolName = tool.kind === "wall" ? "wall" : tool.what;
  const chosenTool = useRef(toolName);
  useEffect(() => {
    if (chosenTool.current === toolName) return;
    chosenTool.current = toolName;
    app.current?.focus();
  }, [toolName]);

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

  const anchor = wallTool?.mode === "drawing" ? wallTool.start.at : null;
  const snapAt = (point: Point, scale: number): Snap =>
    snapPoint({ cursor: point, nodes: project.nodes, anchor, tolerance: px.snap / scale, grid });
  const send = (wall: WallTool, event: WallToolEvent) => {
    const step = wallToolStep(project, wall, event);
    setTool({ kind: "wall", wall: step.tool });
    if (step.command !== null) execute(step.command);
  };
  const placeAt = (point: Point, scale: number): Placement | null => {
    if (tool.kind !== "place") return null;
    const hit = wallAt(project, point, px.snap / scale);
    return hit && placement(project, tool.what, hit, tool.typed);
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
      if (tool.kind === "wall") {
        send(tool.wall, { type: "click", at: snapAt(point, view.scale) });
        return;
      }
      const placed = placeAt(point, view.scale);
      const command = placed && placeCommand(project, placed);
      if (command === null) return;
      execute(command);
      setTool({ ...tool, typed: "" });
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

  const snap = wallTool !== null && cursor !== null && view !== null ? snapAt(cursor, view.scale) : null;
  const placed = cursor !== null && view !== null ? placeAt(cursor, view.scale) : null;
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (tool.kind === "place") {
      const typed = typeKey(tool.typed, event.key);
      if (event.key === "Escape") setTool(wallIdle);
      else if (typed !== null) setTool({ ...tool, typed });
      else if (event.key === "Backspace") setTool({ ...tool, typed: tool.typed.slice(0, -1) });
      else return;
    } else if (event.key === "Escape") send(tool.wall, { type: "cancel" });
    else if (tool.wall.mode === "idle") return;
    else if (typeKey(tool.wall.typed, event.key) !== null) send(tool.wall, { type: "typeLength", text: tool.wall.typed + event.key });
    else if (event.key === "Backspace") send(tool.wall, { type: "typeLength", text: tool.wall.typed.slice(0, -1) });
    else if (event.key === "Enter" && snap !== null) send(tool.wall, { type: "commitLength", toward: snap.at });
    else return;
    event.preventDefault();
  };
  return (
    <div
      ref={app}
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
        onPointerLeave={() => tool.kind === "place" && setCursor(null)}
        onContextMenu={(event) => event.preventDefault()}
      >
        {view !== null && size !== null && (
          <PlanDrawing project={project} view={view} size={size} wallTool={wallTool} snap={snap} placed={placed} selection={selection} />
        )}
      </svg>
      <p aria-live="polite" className="border-t border-neutral-300 bg-white px-3 py-1.5 text-sm text-neutral-700">
        {hint(project, tool, placed)}
      </p>
    </div>
  );
}

const noun = (what: Placeable) => presets[what].label.toLowerCase();

function problemText(project: Project, problem: PlacementProblem): string {
  switch (problem.kind) {
    case "no-room":
      return "Não cabe nesta parede";
    case "taller-than-wall":
      return "Mais alta que a parede";
    case "overlaps-opening":
      return `Sobrepõe a ${noun(lookup(project.openings, problem.openingId).kind)}`;
  }
}

function hint(project: Project, tool: PlanTool, placed: Placement | null): string {
  if (tool.kind === "wall") return wallHint(tool.wall);
  if (placed?.problem) return problemText(project, placed.problem);
  const action = `pôr a ${noun(tool.what)}`;
  if (tool.typed === "") return `Clique numa parede para ${action} · digite a largura (mm) · Esc volta à parede`;
  return `Largura: ${tool.typed} mm · clique numa parede para ${action} · Esc volta à parede`;
}

function wallHint(tool: WallTool): string {
  if (tool.mode === "idle") return "Clique para começar uma parede";
  if (tool.typed === "") return "Clique o próximo canto ou digite o comprimento (mm) · Esc encerra";
  return `Comprimento: ${tool.typed} mm · Enter confirma · Esc encerra`;
}

const sy = (y: number) => -y;
const points = (ps: Point[]) => ps.map((p) => `${p.x},${sy(p.y)}`).join(" ");
const path = (lines: Point[][]) => lines.map((line) => line.map((p, i) => `${i === 0 ? "M" : "L"}${p.x} ${sy(p.y)}`).join("")).join("");

type DrawingProps = {
  project: Project;
  view: View;
  size: Size;
  wallTool: WallTool | null;
  snap: Snap | null;
  placed: Placement | null;
  selection: Selection;
};

function PlanDrawing({ project, view, size, wallTool, snap, placed, selection }: DrawingProps) {
  const selected = (kind: NonNullable<Selection>["kind"], id: string) => selection?.kind === kind && selection.id === id;
  const unit = 1 / view.scale;
  const inside = insideSides(project);
  const dimensionStyle = (thickness: number) => ({
    start: thickness / 2 + px.dimStart * unit,
    offset: thickness / 2 + px.dimOffset * unit,
    tick: px.tick * unit,
    textGap: px.textGap * unit,
  });

  const preview = (() => {
    if (wallTool?.mode !== "drawing" || snap === null) return null;
    const start = wallTool.start.at;
    const end = wallTool.typed === "" ? snap.at : (typedEnd(start, snap.at, wallTool.typed) ?? snap.at);
    if (start.x === end.x && start.y === end.y) return { start, end, dim: null };
    const { command } = wallToolStep(project, wallTool, wallTool.typed === "" ? { type: "click", at: snap } : { type: "commitLength", toward: snap.at });
    const outside = command?.type === "addWall" ? oppositeSide(insideSides(apply(project, command))[command.wallId]) : "right";
    const dim = dimension(start, end, outside, dimensionStyle(0));
    return { start, end, dim: wallTool.typed === "" ? dim : { ...dim, label: wallTool.typed } };
  })();

  return (
    <>
      <Grid view={view} size={size} />
      <g fill={colors.zone} fillOpacity={0.15} stroke={colors.zone} strokeWidth={px.stroke * unit}>
        {Object.values(project.zones).map(
          (zone) =>
            zone.kind === "floor" && (
              <polygon
                key={zone.id}
                data-zone-id={zone.id}
                data-kind="floor"
                data-selected={selected("zone", zone.id) || undefined}
                points={points(zone.polygon)}
                {...(selected("zone", zone.id) && { fill: colors.preview, stroke: colors.preview })}
              />
            ),
        )}
      </g>
      <g fill={colors.wall} stroke={colors.wall} strokeWidth={px.stroke * unit} strokeLinejoin="round">
        {Object.values(project.walls).map((wall) => {
          const { a, b } = wallEnds(project, wall);
          return (
            <polygon
              key={wall.id}
              data-wall-id={wall.id}
              data-from={`${a.x},${a.y}`}
              data-to={`${b.x},${b.y}`}
              data-selected={selected("wall", wall.id) || undefined}
              points={points(wallFootprint(project, wall))}
              {...(selected("wall", wall.id) && { fill: colors.preview, stroke: colors.preview })}
            />
          );
        })}
      </g>
      {Object.values(project.openings).map((opening) => {
        const wall = lookup(project.walls, opening.wallId);
        return (
          <g
            key={opening.id}
            data-opening-id={opening.id}
            data-kind={opening.kind}
            data-wall={wall.id}
            data-offset={opening.rect.offset}
            data-width={opening.rect.width}
            data-swing-side={opening.kind === "door" ? opening.swing.side : undefined}
            data-hinge={opening.kind === "door" ? opening.swing.hinge : undefined}
            data-selected={selected("opening", opening.id) || undefined}
          >
            <OpeningMark project={project} wall={wall} opening={opening} unit={unit} color={selected("opening", opening.id) ? colors.preview : colors.wall} />
          </g>
        );
      })}
      {Object.values(project.zones).map((zone) => {
        if (zone.kind !== "wall") return null;
        const wall = lookup(project.walls, zone.wallId);
        return (
          <g
            key={zone.id}
            data-zone-id={zone.id}
            data-kind="wall"
            data-wall={wall.id}
            data-side={zone.side}
            data-offset={zone.rect.offset}
            data-width={zone.rect.width}
            data-selected={selected("zone", zone.id) || undefined}
          >
            <ZoneMark project={project} wall={wall} side={zone.side} rect={zone.rect} unit={unit} color={selected("zone", zone.id) ? colors.preview : colors.zone} />
          </g>
        );
      })}
      <g stroke={colors.dimension} fill={colors.dimension} strokeWidth={px.stroke * unit} fontSize={px.font * unit}>
        {Object.values(project.walls).map((wall) => {
          const { a, b } = wallEnds(project, wall);
          return <DimensionMark key={wall.id} id={wall.id} dim={dimension(a, b, oppositeSide(inside[wall.id]), dimensionStyle(wall.thickness))} />;
        })}
      </g>
      {snap !== null && <SnapMarker snap={snap} anchor={wallTool?.mode === "drawing" ? wallTool.start.at : null} view={view} size={size} />}
      {placed !== null && <PlacementPreview project={project} placed={placed} inside={inside[placed.wallId]} unit={unit} />}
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

type MarkProps = { project: Project; wall: Wall; unit: number; color: string };

function OpeningMark({ project, wall, opening, unit, color }: MarkProps & { opening: Opening }) {
  const symbol = openingSymbol(project, wall, opening, unit);
  return (
    <>
      <polygon points={points(symbol.cut)} fill={colors.background} />
      <path d={path(symbol.lines)} fill="none" stroke={color} strokeWidth={px.stroke * unit} />
    </>
  );
}

function ZoneMark({ project, wall, side, rect, unit, color }: MarkProps & { side: WallSide; rect: WallRect }) {
  return (
    <polygon
      points={points(zoneStrip(project, wall, side, rect, px.zoneDepth * unit))}
      fill={color}
      fillOpacity={0.35}
      stroke={color}
      strokeWidth={px.stroke * unit}
    />
  );
}

function PlacementPreview({ project, placed, inside, unit }: { project: Project; placed: Placement; inside: WallSide; unit: number }) {
  const wall = lookup(project.walls, placed.wallId);
  const color = placed.problem === null ? colors.preview : colors.problem;
  const { offset, width } = placed.rect;
  const item = placedItem(project, placed);
  const at = alongWall(project, wall);
  const half = wall.thickness / 2;
  const dim = dimension(at(offset, 0), at(offset + width, 0), oppositeSide(inside), {
    start: half + px.dimStart * unit,
    offset: half + px.previewDimOffset * unit,
    tick: px.tick * unit,
    textGap: px.textGap * unit,
  });
  return (
    <g data-preview={placed.what} data-problem={placed.problem?.kind}>
      {item.kind === "wall" ? (
        <ZoneMark project={project} wall={wall} side={item.side} rect={item.rect} unit={unit} color={color} />
      ) : (
        <OpeningMark project={project} wall={wall} opening={item} unit={unit} color={color} />
      )}
      <g stroke={color} fill={color} strokeWidth={px.stroke * unit} fontSize={px.font * unit}>
        <DimensionMark id="preview" dim={{ ...dim, label: String(width) }} />
      </g>
    </g>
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
