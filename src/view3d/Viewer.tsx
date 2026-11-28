import { Bounds, Edges, Grid, OrbitControls } from "@react-three/drei";
import { Canvas } from "@react-three/fiber";
import { useEffect, useMemo, type ReactNode } from "react";
import * as THREE from "three";
import type { Catalog } from "../model/catalog";
import { lookup, type Project, type Wall, type WallRect, type WallSide } from "../model/project";
import { pieceRect } from "../model/geometry";
import { planToWorld, sideSign, wallFrame, wallMesh, type WallStructure } from "./wallGeometry";

const colors = {
  background: "#f7f7f5",
  wall: "#ffffff",
  edge: "#2a2a2a",
  piece: "#c8a878",
  zone: "#e0403a",
};

const faceMaterial = { polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 } as const;

export function Viewer({ project, catalog }: { project: Project; catalog: Catalog }) {
  const center = useMemo(() => {
    const box = new THREE.Box3();
    for (const node of Object.values(project.nodes)) box.expandByPoint(new THREE.Vector3(...planToWorld(node.at.x, node.at.y, 0)));
    return box.isEmpty() ? new THREE.Vector3() : box.getCenter(new THREE.Vector3());
  }, [project.nodes]);
  const structure: WallStructure = useMemo(
    () => ({ nodes: project.nodes, walls: project.walls, openings: project.openings }),
    [project.nodes, project.walls, project.openings],
  );

  return (
    <Canvas orthographic camera={{ position: [center.x + 8, 9, center.z + 10], zoom: 100, near: 0.1, far: 1000 }}>
      <color attach="background" args={[colors.background]} />
      <ambientLight intensity={1.6} />
      <directionalLight position={[4, 10, 6]} intensity={1.4} />
      <Grid
        position={[center.x, 0, center.z]}
        args={[20, 20]}
        cellSize={0.1}
        cellThickness={0.5}
        cellColor="#dcdcd8"
        sectionSize={1}
        sectionThickness={1}
        sectionColor="#b4b4ae"
        fadeDistance={1000}
      />
      <Bounds fit clip observe margin={1.2}>
        {Object.values(project.walls).map((wall) => (
          <WallSolid key={wall.id} structure={structure} wall={wall} />
        ))}
      </Bounds>
      {Object.values(project.pieces).map((piece) => {
        const type = lookup(catalog, piece.typeId);
        const { wallId, side } = piece.mount;
        return (
          <WallBox
            key={piece.id}
            project={project}
            wall={lookup(project.walls, wallId)}
            side={side}
            rect={pieceRect(piece, type)}
            depth={type.size.depth}
          >
            <meshLambertMaterial color={colors.piece} {...faceMaterial} />
            <Edges color={colors.edge} />
          </WallBox>
        );
      })}
      {Object.values(project.zones).map((zone) =>
        zone.kind === "wall" ? (
          <WallBox
            key={zone.id}
            project={project}
            wall={lookup(project.walls, zone.wallId)}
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
      <OrbitControls makeDefault />
    </Canvas>
  );
}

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
    <mesh geometry={geometry}>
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
}: {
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
    <mesh position={position} rotation={[0, frame.rotationY, 0]}>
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
