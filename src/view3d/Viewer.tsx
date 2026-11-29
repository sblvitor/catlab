import { Bounds, Edges, Grid, OrbitControls, useBounds } from "@react-three/drei";
import { Canvas, type EventHandlers, type ThreeEvent } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import * as THREE from "three";
import type { Catalog } from "../model/catalog";
import { apply, type Command } from "../model/commands";
import { pieceRect, sideSign, slideOnWall } from "../model/geometry";
import type { PieceId } from "../model/ids";
import { lookup, type Piece, type Project, type Wall, type WallRect, type WallSide } from "../model/project";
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
};

const faceMaterial = { polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 } as const;

type PieceDrag = { pieceId: PieceId; grab: { offset: number; elevation: number }; mount: Piece["mount"] };

type Props = {
  project: Project;
  catalog: Catalog;
  execute: (command: Command) => void;
  fitRequest: number;
  selectedPiece: PieceId | null;
  onSelectPiece: (id: PieceId) => void;
};

export function Viewer({ project, catalog, execute, fitRequest, selectedPiece, onSelectPiece }: Props) {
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

  const startDrag = (piece: Piece) => (event: ThreeEvent<PointerEvent>) => {
    if (event.button !== 0) return;
    onSelectPiece(piece.id);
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
    <div className={`relative h-full w-full ${dragging ? "cursor-grabbing" : hovered !== null ? "cursor-grab" : ""}`}>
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
        <Bounds fit clip margin={1.2}>
          {Object.values(shown.walls).map((wall) => (
            <WallSolid key={wall.id} structure={structure} wall={wall} />
          ))}
          <Refit empty={box.isEmpty()} request={fitRequest} />
        </Bounds>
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
            >
              <meshLambertMaterial color={warned.has(piece.id) ? colors.warning : colors.piece} {...faceMaterial} />
              {piece.id === selectedPiece ? <Edges color={colors.selected} lineWidth={3} /> : <Edges color={colors.edge} />}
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
            >
              <meshBasicMaterial color={colors.zone} transparent opacity={0.35} depthWrite={false} />
              <Edges color={colors.zone} />
            </WallBox>
          ) : (
            <FloorZone key={zone.id} polygon={zone.polygon} />
          ),
        )}
        <OrbitControls makeDefault enabled={!dragging} />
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

function Refit({ empty, request }: { empty: boolean; request: number }) {
  const bounds = useBounds();
  const last = useRef({ empty, request });
  useEffect(() => {
    const was = last.current;
    last.current = { empty, request };
    if (was.request !== request || (was.empty && !empty)) bounds.refresh().reset().fit().clip();
  }, [bounds, empty, request]);
  return null;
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

const occlude = (event: ThreeEvent<PointerEvent>) => event.stopPropagation();

function WallSolid({ structure, wall }: { structure: WallStructure; wall: Wall }) {
  const geometry = useMemo(() => {
    const { positions, indices } = wallMesh(structure, wall);
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    g.setIndex(new THREE.BufferAttribute(indices, 1));
    g.computeVertexNormals();
    return g;
  }, [structure, wall]);
  useEffect(() => () => geometry.dispose(), [geometry]);

  return (
    <mesh geometry={geometry} onPointerOver={occlude} onPointerMove={occlude} onPointerDown={occlude}>
      <meshLambertMaterial color={colors.wall} {...faceMaterial} />
      <Edges color={colors.edge} />
    </mesh>
  );
}

function WallBox({
  project,
  wall,
  side,
  rect,
  depth,
  gap = 0,
  children,
  ...handlers
}: EventHandlers & {
  project: Project;
  wall: Wall;
  side: WallSide;
  rect: WallRect;
  depth: number;
  gap?: number;
  children: ReactNode;
}) {
  const frame = wallFrame(project, wall);
  const w = sideSign(side) * (wall.thickness / 2 + gap + depth / 2);
  const position = frame.point(rect.offset + rect.width / 2, rect.elevation + rect.height / 2, w);
  return (
    <mesh position={position} rotation={[0, frame.rotationY, 0]} {...handlers}>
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
