import { useEffect, useRef, useState, type PointerEvent } from "react";
import { oppositeSide, wallEnds } from "../model/geometry";
import { lookup, type Node, type Opening, type Project, type Wall, type WallRect, type WallSide } from "../model/project";
import { insideSides } from "../model/room";
import { mm } from "../model/units";
import type { Selection } from "../shell/selection";
import { placedItem, type Placement } from "../tools/placeTool";
import type { Point, Snap } from "../tools/snap";
import type { Pointer, ToolPreview, WallSegment } from "../tools/tool";
import { alongWall, dimension, openingSymbol, wallFootprint, zoneStrip, type Dimension, type DimensionStyle, type Segment } from "./drawing";
import { fitView, panBy, toPlan, viewBox, zoomAt, type PlanView as View, type Size } from "./view";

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
  preview: ToolPreview;
  selection: Selection;
  onPointer: (pointer: Pointer | null) => void;
  onClick: (pointer: Pointer) => void;
};

export function PlanView({ project, preview, selection, onPointer, onClick }: Props) {
  const svg = useRef<SVGSVGElement>(null);
  const [initialNodes] = useState(project.nodes);
  const [size, setSize] = useState<Size | null>(null);
  const [view, setView] = useState<View | null>(null);
  const [pan, setPan] = useState<Pan | null>(null);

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

  const pointer = (event: PointerEvent): Pointer | null => {
    if (view === null || size === null) return null;
    const rect = event.currentTarget.getBoundingClientRect();
    return { at: toPlan(view, size, { x: event.clientX - rect.left, y: event.clientY - rect.top }), tolerance: px.snap / view.scale };
  };
  const onPointerDown = (event: PointerEvent<SVGSVGElement>) => {
    if (event.button === 0) {
      const at = pointer(event);
      if (at === null) return;
      onPointer(at);
      onClick(at);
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
    onPointer(pointer(event));
  };
  const endPan = (event: PointerEvent<SVGSVGElement>) => {
    if (pan === null || pan.pointerId !== event.pointerId) return;
    event.currentTarget.releasePointerCapture(event.pointerId);
    setPan(null);
  };

  return (
    <svg
      ref={svg}
      aria-label="Planta"
      className="h-full w-full cursor-crosshair touch-none bg-[#f7f7f5] select-none"
      viewBox={view !== null && size !== null ? viewBox(view, size) : undefined}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={endPan}
      onPointerCancel={endPan}
      onPointerLeave={() => onPointer(null)}
      onContextMenu={(event) => event.preventDefault()}
    >
      {view !== null && size !== null && <PlanDrawing project={project} view={view} size={size} preview={preview} selection={selection} />}
    </svg>
  );
}

const sy = (y: number) => -y;
const points = (ps: Point[]) => ps.map((p) => `${p.x},${sy(p.y)}`).join(" ");
const path = (lines: Point[][]) => lines.map((line) => line.map((p, i) => `${i === 0 ? "M" : "L"}${p.x} ${sy(p.y)}`).join("")).join("");

type DrawingProps = { project: Project; view: View; size: Size; preview: ToolPreview; selection: Selection };

function PlanDrawing({ project, view, size, preview, selection }: DrawingProps) {
  const selected = (kind: NonNullable<Selection>["kind"], id: string) => selection?.kind === kind && selection.id === id;
  const unit = 1 / view.scale;
  const inside = insideSides(project);
  const dimensionStyle = (thickness: number) => ({
    start: thickness / 2 + px.dimStart * unit,
    offset: thickness / 2 + px.dimOffset * unit,
    tick: px.tick * unit,
    textGap: px.textGap * unit,
  });

  const segment = preview.kind === "wall" ? preview.segment : null;
  const placed = preview.kind === "place" ? preview.placement : null;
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
      {preview.kind === "wall" && <SnapMarker snap={preview.snap} anchor={segment?.start ?? null} view={view} size={size} />}
      {placed !== null && <PlacementPreview project={project} placed={placed} inside={inside[placed.wallId]} unit={unit} />}
      {segment !== null && <SegmentPreview segment={segment} unit={unit} dimensionStyle={dimensionStyle(0)} />}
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

function SegmentPreview({ segment, unit, dimensionStyle }: { segment: WallSegment; unit: number; dimensionStyle: DimensionStyle }) {
  const { start, end } = segment;
  return (
    <g stroke={colors.preview} fill={colors.preview} strokeWidth={px.stroke * unit} fontSize={px.font * unit}>
      <line
        x1={start.x}
        y1={sy(start.y)}
        x2={end.x}
        y2={sy(end.y)}
        strokeWidth={1.5 * unit}
        strokeDasharray={`${6 * unit} ${4 * unit}`}
      />
      <DimensionMark id="preview" dim={{ ...dimension(start, end, segment.outside, dimensionStyle), label: segment.label }} />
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
