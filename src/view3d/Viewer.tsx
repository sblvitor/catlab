import { Bounds, Edges, Grid, Html, Line, OrbitControls, useBounds } from "@react-three/drei";
import { Canvas, type EventHandlers, type ThreeEvent } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import * as THREE from "three";
import type { Catalog } from "../model/catalog";
import { apply, type Command } from "../model/commands";
import { openingRect, pieceRect, sideSign, slideOnWall, wallEnds } from "../model/geometry";
import type { PieceId } from "../model/ids";
import { lookup, type Opening, type Piece, type Project, type Wall, type WallRect, type WallSide } from "../model/project";
import type { Selection } from "../shell/selection";
import type { Placement } from "../tools/placeTool";
import type { Snap } from "../tools/snap";
import type { Pointer, ToolPreview, WallSegment } from "../tools/tool";
import { planToWorld, wallFrame, wallMesh, type WallStructure } from "./wallGeometry";
import { placementWarnings } from "./warnings";

const colors = {
  background: "#f7f7f5",
  wall: "#ffffff",
  edge: "#2a2a2a",
  piece: "#c8a878",
  warning: "#f08c28",
  zone: "#e0403a",
  selected: "#2563eb",
  selectedFace: "#dbe6fd",
  door: "#b08a5a",
  glass: "#a9c8de",
  problem: "#dc2626",
  snap: "#e8590c",
};

const snapPx = 10;
const clickSlop = 4;
const orbitMouse = { LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.PAN };
const createMouse = { LEFT: undefined, MIDDLE: THREE.MOUSE.ROTATE, RIGHT: THREE.MOUSE.PAN };

const faceMaterial = { polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 } as const;

type PieceDrag = { pieceId: PieceId; grab: { offset: number; elevation: number }; mount: Piece["mount"] };

type Props = {
  project: Project;
  catalog: Catalog;
  execute: (command: Command) => void;
  fitRequest: number;
  selection: Selection;
  onSelect: (selection: Selection) => void;
  creating: boolean;
  preview: ToolPreview;
  onPointer: (pointer: Pointer | null) => void;
  onClick: (pointer: Pointer) => void;
};

export function Viewer({ project, catalog, execute, fitRequest, selection, onSelect, creating, preview, onPointer, onClick }: Props) {
  const [drag, setDrag] = useState<PieceDrag | null>(null);
  const [hovered, setHovered] = useState<PieceId | null>(null);
  const shown = useMemo(
    () => (drag === null ? project : apply(project, { type: "movePiece", pieceId: drag.pieceId, mount: drag.mount })),
    [project, drag],
  );
  const warnings = useMemo(() => placementWarnings(shown, catalog), [shown, catalog]);
  const warned = new Set(warnings.flatMap((w) => (w.item.kind === "piece" ? [w.item.id] : [])));
  const dragging = drag !== null;
  useEffect(() => {
    if (!dragging) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setDrag(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [dragging]);

  const selected = (kind: NonNullable<Selection>["kind"], id: string) => selection?.kind === kind && selection.id === id;
  const surface = (item: Selection): EventHandlers => ({
    onPointerOver: stop,
    onPointerDown: stop,
    onPointerMove: (event) => {
      event.stopPropagation();
      onPointer(pointerOf(event));
    },
    onClick: (event) => {
      event.stopPropagation();
      if (event.delta > clickSlop) return;
      if (creating) onClick(pointerOf(event));
      else if (item !== null) onSelect(item);
    },
  });

  const startDrag = (piece: Piece) => (event: ThreeEvent<PointerEvent>) => {
    if (creating || event.button !== 0) return;
    onSelect({ kind: "piece", id: piece.id });
    const at = pointOnFace(project, piece.mount, event.ray);
    if (at === null) return;
    event.stopPropagation();
    (event.target as Element).setPointerCapture(event.pointerId);
    const { offset, elevation } = piece.mount;
    setDrag({ pieceId: piece.id, grab: { offset: at.offset - offset, elevation: at.elevation - elevation }, mount: piece.mount });
  };
  const slide = (current: PieceDrag, ray: THREE.Ray): Piece["mount"] => {
    const at = pointOnFace(project, current.mount, ray);
    if (at === null) return current.mount;
    const { size } = lookup(catalog, lookup(project.pieces, current.pieceId).typeId);
    const wall = lookup(project.walls, current.mount.wallId);
    const { grab } = current;
    return { ...current.mount, ...slideOnWall(project, wall, current.mount.side, size, at.offset - grab.offset, at.elevation - grab.elevation) };
  };
  const moveDrag = (event: ThreeEvent<PointerEvent>) => {
    if (drag !== null) setDrag({ ...drag, mount: slide(drag, event.ray) });
  };
  const endDrag = (event: ThreeEvent<PointerEvent>) => {
    if (drag === null) return;
    (event.target as Element).releasePointerCapture(event.pointerId);
    setDrag(null);
    execute({ type: "movePiece", pieceId: drag.pieceId, mount: slide(drag, event.ray) });
  };

  const box = useMemo(() => {
    const box = new THREE.Box3();
    for (const node of Object.values(shown.nodes)) box.expandByPoint(new THREE.Vector3(...planToWorld(node.at.x, node.at.y, 0)));
    return box;
  }, [shown.nodes]);
  const center = box.isEmpty() ? new THREE.Vector3() : box.getCenter(new THREE.Vector3());
  const structure: WallStructure = useMemo(
    () => ({ nodes: shown.nodes, walls: shown.walls, openings: shown.openings }),
    [shown.nodes, shown.walls, shown.openings],
  );

  return (
    <div
      className={`relative h-full w-full ${dragging ? "cursor-grabbing" : creating ? "cursor-crosshair" : hovered !== null ? "cursor-grab" : ""}`}
      onPointerLeave={() => onPointer(null)}
    >
      <Canvas orthographic camera={{ position: [center.x + 8, 9, center.z + 10], zoom: 100, near: 0.1, far: 1000 }}>
        <color attach="background" args={[colors.background]} />
        <ambientLight intensity={1.6} />
        <directionalLight position={[4, 10, 6]} intensity={1.4} />
        <Grid
          args={[20, 20]}
          cellSize={0.1}
          cellThickness={0.5}
          cellColor="#dcdcd8"
          sectionSize={1}
          sectionThickness={1}
          sectionColor="#b4b4ae"
          fadeDistance={1000}
        />
        <mesh rotation={[-Math.PI / 2, 0, 0]} visible={false} {...surface(null)}>
          <planeGeometry args={[1000, 1000]} />
        </mesh>
        <Bounds fit clip margin={1.2}>
          {Object.values(shown.walls).map((wall) => (
            <WallSolid key={wall.id} structure={structure} wall={wall} selected={selected("wall", wall.id)} {...surface({ kind: "wall", id: wall.id })} />
          ))}
          <Refit request={fitRequest} />
        </Bounds>
        {Object.values(shown.openings).map((opening) => (
          <OpeningPanel
            key={opening.id}
            project={shown}
            opening={opening}
            selected={selected("opening", opening.id)}
            {...surface({ kind: "opening", id: opening.id })}
          />
        ))}
        {Object.values(shown.pieces).map((piece) => {
          const type = lookup(catalog, piece.typeId);
          const { wallId, side } = piece.mount;
          return (
            <WallBox
              key={piece.id}
              project={shown}
              wall={lookup(shown.walls, wallId)}
              side={side}
              rect={pieceRect(piece, type)}
              depth={type.size.depth}
              onPointerDown={startDrag(piece)}
              onPointerMove={moveDrag}
              onPointerUp={endDrag}
              onPointerCancel={() => setDrag(null)}
              onPointerOver={() => setHovered(piece.id)}
              onPointerOut={() => setHovered((id) => (id === piece.id ? null : id))}
              onClick={creating ? undefined : stop}
            >
              <meshLambertMaterial color={warned.has(piece.id) ? colors.warning : colors.piece} {...faceMaterial} />
              {selected("piece", piece.id) ? <Edges color={colors.selected} lineWidth={3} /> : <Edges color={colors.edge} />}
            </WallBox>
          );
        })}
        {Object.values(shown.zones).map((zone) =>
          zone.kind === "wall" ? (
            <WallBox
              key={zone.id}
              project={shown}
              wall={lookup(shown.walls, zone.wallId)}
              side={zone.side}
              rect={zone.rect}
              depth={2}
              gap={2}
              userData={{ zone: zone.id, wall: zone.wallId, side: zone.side, offset: zone.rect.offset, width: zone.rect.width, selected: selected("zone", zone.id) }}
              onClick={
                creating
                  ? undefined
                  : (event) => {
                      event.stopPropagation();
                      if (event.delta <= clickSlop) onSelect({ kind: "zone", id: zone.id });
                    }
              }
            >
              <meshBasicMaterial color={selected("zone", zone.id) ? colors.selected : colors.zone} transparent opacity={0.35} depthWrite={false} />
              <Edges color={selected("zone", zone.id) ? colors.selected : colors.zone} />
            </WallBox>
          ) : (
            <FloorZone key={zone.id} polygon={zone.polygon} />
          ),
        )}
        <PreviewMarks project={shown} preview={preview} />
        <OrbitControls makeDefault enabled={!dragging} mouseButtons={creating ? createMouse : orbitMouse} />
      </Canvas>
      {warnings.length > 0 && (
        <ul
          aria-label="Avisos de posicionamento"
          className="pointer-events-none absolute top-3 left-3 max-w-sm space-y-1 rounded border border-amber-300 bg-amber-50/95 px-3 py-2 text-sm text-amber-950 shadow-sm"
        >
          {warnings.map((warning, index) => (
            <li key={index}>{warning.text}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Refit({ request }: { request: number }) {
  const bounds = useBounds();
  const last = useRef(request);
  useEffect(() => {
    if (last.current === request) return;
    last.current = request;
    bounds.refresh().reset().fit().clip();
  }, [bounds, request]);
  return null;
}

function pointerOf(event: ThreeEvent<PointerEvent | MouseEvent>): Pointer {
  const zoom = (event.camera as THREE.OrthographicCamera).zoom;
  return { at: { x: event.point.x * 1000, y: -event.point.z * 1000 }, tolerance: (snapPx * 1000) / zoom };
}

function pointOnFace(project: Project, mount: Piece["mount"], ray: THREE.Ray): { offset: number; elevation: number } | null {
  const wall = lookup(project.walls, mount.wallId);
  const frame = wallFrame(project, wall);
  const face = (sideSign(mount.side) * wall.thickness) / 2;
  const origin = new THREE.Vector3(...frame.point(0, 0, face));
  const normal = new THREE.Vector3(...frame.point(0, 0, face + 1)).sub(origin).normalize();
  const hit = ray.intersectPlane(new THREE.Plane().setFromNormalAndCoplanarPoint(normal, origin), new THREE.Vector3());
  return hit && frame.toWall(hit.toArray());
}

const stop = (event: ThreeEvent<PointerEvent | MouseEvent>) => event.stopPropagation();

function WallSolid({ structure, wall, selected, ...handlers }: EventHandlers & { structure: WallStructure; wall: Wall; selected: boolean }) {
  const geometry = useMemo(() => {
    const { positions, indices } = wallMesh(structure, wall);
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    g.setIndex(new THREE.BufferAttribute(indices, 1));
    g.computeVertexNormals();
    return g;
  }, [structure, wall]);
  useEffect(() => () => geometry.dispose(), [geometry]);

  const { a, b } = wallEnds(structure, wall);
  return (
    <mesh geometry={geometry} userData={{ wall: wall.id, from: [a.x, a.y], to: [b.x, b.y], selected }} {...handlers}>
      <meshLambertMaterial color={selected ? colors.selectedFace : colors.wall} {...faceMaterial} />
      {selected ? <Edges color={colors.selected} lineWidth={3} /> : <Edges color={colors.edge} />}
    </mesh>
  );
}

type BoxProps = EventHandlers & { project: Project; wall: Wall; rect: WallRect; depth: number; userData?: Record<string, unknown>; children: ReactNode };

function WallBox({ side, gap = 0, ...props }: BoxProps & { side: WallSide; gap?: number }) {
  return <CentredBox {...props} across={sideSign(side) * (props.wall.thickness / 2 + gap + props.depth / 2)} />;
}

function CentredBox({ project, wall, rect, depth, across = 0, children, ...rest }: BoxProps & { across?: number }) {
  const frame = wallFrame(project, wall);
  const position = frame.point(rect.offset + rect.width / 2, rect.elevation + rect.height / 2, across);
  return (
    <mesh position={position} rotation={[0, frame.rotationY, 0]} {...rest}>
      <boxGeometry args={[rect.width / 1000, rect.height / 1000, depth / 1000]} />
      {children}
    </mesh>
  );
}

function FloorZone({ polygon }: { polygon: { x: number; y: number }[] }) {
  const geometry = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(polygon.flatMap((p) => planToWorld(p.x, p.y, 3)), 3));
    const outline = polygon.map((p) => new THREE.Vector2(p.x, p.y));
    g.setIndex(THREE.ShapeUtils.triangulateShape(outline, []).flat());
    return g;
  }, [polygon]);
  useEffect(() => () => geometry.dispose(), [geometry]);

  return (
    <mesh geometry={geometry}>
      <meshBasicMaterial color={colors.zone} transparent opacity={0.3} depthWrite={false} side={THREE.DoubleSide} />
    </mesh>
  );
}

const panelDepth = { door: 40, window: 10 };

function OpeningPanel({ project, opening, selected, ...handlers }: EventHandlers & { project: Project; opening: Opening; selected: boolean }) {
  const { kind, wallId, rect } = opening;
  return (
    <CentredBox
      project={project}
      wall={lookup(project.walls, wallId)}
      rect={openingRect(opening)}
      depth={panelDepth[kind]}
      userData={{ opening: opening.id, kind, wall: wallId, offset: rect.offset, width: rect.width, selected }}
      {...handlers}
    >
      <meshLambertMaterial
        color={selected ? colors.selected : kind === "door" ? colors.door : colors.glass}
        transparent={kind === "window"}
        opacity={kind === "window" ? 0.5 : 1}
        {...faceMaterial}
      />
      <Edges color={selected ? colors.selected : colors.edge} />
    </CentredBox>
  );
}

const lift = 3;
const markerSize = 80;

function PreviewMarks({ project, preview }: { project: Project; preview: ToolPreview }) {
  switch (preview.kind) {
    case "none":
      return null;
    case "place":
      return preview.placement && <PlacementGhost project={project} placed={preview.placement} />;
    case "wall":
      return (
        <>
          <SnapMark snap={preview.snap} />
          {preview.segment && <SegmentMark segment={preview.segment} />}
        </>
      );
  }
}

function SnapMark({ snap }: { snap: Snap }) {
  const { x, y } = snap.at;
  const r = markerSize / 2;
  const at = (dx: number, dy: number) => planToWorld(x + dx, y + dy, lift);
  const points =
    snap.kind === "node" ? [at(-r, -r), at(r, -r), at(r, r), at(-r, r), at(-r, -r)] : [at(-r, 0), at(r, 0), at(0, 0), at(0, -r), at(0, r)];
  return <Line points={points} color={colors.snap} lineWidth={2} depthTest={false} renderOrder={2} userData={{ snap: snap.kind }} />;
}

function SegmentMark({ segment }: { segment: WallSegment }) {
  const { start, end, label } = segment;
  const middle = planToWorld((start.x + end.x) / 2, (start.y + end.y) / 2, lift);
  return (
    <>
      <Line
        points={[planToWorld(start.x, start.y, lift), planToWorld(end.x, end.y, lift)]}
        color={colors.selected}
        lineWidth={2}
        dashed
        dashSize={0.06}
        gapSize={0.04}
        depthTest={false}
        renderOrder={2}
      />
      <Html position={middle} center zIndexRange={[10, 0]} style={{ pointerEvents: "none" }}>
        <span data-preview-label className="rounded bg-white/90 px-1 text-xs whitespace-nowrap text-blue-700 shadow-sm">
          {label}
        </span>
      </Html>
    </>
  );
}

function PlacementGhost({ project, placed }: { project: Project; placed: Placement }) {
  const wall = lookup(project.walls, placed.wallId);
  const color = placed.problem === null ? colors.selected : colors.problem;
  const box = { project, wall, rect: placed.rect, userData: { preview: placed.what, problem: placed.problem?.kind ?? null } };
  const material = <meshBasicMaterial color={color} transparent opacity={0.35} depthWrite={false} />;
  return placed.what === "zone" ? (
    <WallBox {...box} side={placed.side} depth={2} gap={2}>
      {material}
    </WallBox>
  ) : (
    <CentredBox {...box} depth={wall.thickness + 20}>
      {material}
      <Edges color={color} />
    </CentredBox>
  );
}
