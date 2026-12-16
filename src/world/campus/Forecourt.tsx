"use client";
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState } from "react";
import { BufferGeometry, Group, IcosahedronGeometry, Mesh, Path, Shape, Vector3 } from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { documents } from "@/content/documents";
import { interactables as I } from "@/content/interactables";
import { useInteractable } from "@/engine/interaction/interaction";
import { sit } from "@/engine/player/player";
import { read } from "@/state/game";
import { Builder, Structure } from "../kit/build";
import { Figure } from "../kit/Figure";
import { mat } from "../kit/materials";
import { Sign } from "../kit/Sign";
import { Water } from "../kit/Water";
import { BENCH, PLINTH, POOL, STAIR, TREE } from "./plan";

const GHOST = { coat: "#fff", legs: "#fff", skin: "#fff", hair: "#fff", shoe: "#fff", hat: "#fff" };
const STAIR_END = STAIR.z0 - STAIR.steps * STAIR.run;
const STAIR_TOP = STAIR.steps * STAIR.rise;

function build() {
  const b = new Builder();

  // Ground, in four slabs around the pool.
  const slab = (x0: number, x1: number, z0: number, z1: number) =>
    b.box("paving", [x1 - x0, 1, z1 - z0], [(x0 + x1) / 2, -1, (z0 + z1) / 2]);
  slab(-34.5, -POOL.x, -32, 42.5);
  slab(POOL.x, 34.5, -32, 42.5);
  slab(-POOL.x, POOL.x, -32, POOL.z0);
  slab(-POOL.x, POOL.x, POOL.z1, 42.5);
  const poolZ = (POOL.z0 + POOL.z1) / 2;
  const poolL = POOL.z1 - POOL.z0;
  b.box("pool", [POOL.x * 2, 0.5, poolL], [0, -0.78, poolZ]);
  for (const s of [-1, 1]) {
    b.box("bone", [0.45, 0.04, poolL + 0.9], [s * (POOL.x + 0.225), 0, poolZ]);
    b.box("bone", [POOL.x * 2, 0.04, 0.45], [0, 0, poolZ + s * (poolL / 2 + 0.225)]);
  }

  // Perimeter.
  const side = Math.PI / 2;
  b.wall("bone", { size: [55, 3.2, 0.6], position: [-34.2, 0, 15], rotationY: side });
  b.wall("lilac", { size: [55, 4.8, 0.6], position: [34.2, 0, 15], rotationY: side });
  b.wall("bone", { size: [69, 3.2, 0.6], position: [0, 0, 42.2], openings: [{ x: 0, y: 0, w: 4.4, h: 2.7 }] });
  b.block([4.4, 2.7, 0.2], [0, 0, 42.2]);
  for (let x = -2.05; x < 2.2; x += 0.205) b.cylinder("ink", 0.02, 2.7, [x, 0, 42.2], { segments: 8, solid: false });
  for (const y of [0.25, 2.3]) b.box("ink", [4.4, 0.06, 0.06], [0, y, 42.2], { solid: false });
  for (const s of [-1, 1]) b.wall("blush", { size: [18.6, 4.2, 0.6], position: [s * 25.1, 0, -12], openings: [] });

  // The rose wall. Its window lands on the paving as a square of light.
  b.wall("rose", {
    size: [40, 8, 0.9],
    position: [-22, 0, 14],
    rotationY: side,
    openings: [{ x: 5, y: 1.6, w: 4.2, h: 4.2 }],
  });

  // A staircase with complete confidence and no destination.
  for (let i = 0; i < STAIR.steps; i++)
    b.box("ochre", [2.6, (i + 1) * STAIR.rise, STAIR.run], [STAIR.x, 0, STAIR.z0 - (i + 0.5) * STAIR.run]);
  b.box("ochre", [2.6, STAIR_TOP, 2.4], [STAIR.x, 0, STAIR_END - 1.2]);

  // The monument.
  const [px, , pz] = PLINTH;
  b.box("bone", [5, 0.3, 5], [px, 0, pz]);
  b.box("bone", [3.6, 2.9, 3.6], [px, 0.3, pz]);
  b.box("bone", [3.9, 0.22, 3.9], [px, 3.2, pz]);
  b.box("brass", [1.5, 0.75, 0.04], [px, 1.35, pz + 1.82], { solid: false });

  // Tree and bench.
  const [tx, , tz] = TREE;
  b.cylinder("terracotta", 2, 0.5, [tx, 0, tz], { segments: 56 });
  b.cylinder("trunk", 1.8, 0.02, [tx, 0.49, tz], { segments: 48, solid: false });
  b.cylinder("trunk", 0.26, 3.4, [tx, 0.4, tz], { top: 0.15, segments: 14 });
  const [bx, , bz] = BENCH;
  b.box("walnut", [0.55, 0.07, 3], [bx, 0.4, bz]);
  for (const s of [-1, 1]) b.box("bone", [0.45, 0.4, 0.3], [bx, 0, bz + s * 1.1]);

  return b.finish();
}

/** Out of reach. Gives the horizon something to be quiet about. */
function buildDistance() {
  const b = new Builder();
  const arches = Array.from({ length: 13 }, (_, i) => ({ x: (i - 6) * 9, y: 0, w: 6, h: 11, arch: true }));
  b.wall("blush", { size: [120, 16, 4], position: [-118, 0, -60], rotationY: 0.9, openings: arches });
  b.wall("bone", { size: [120, 13, 4], position: [128, 0, 10], rotationY: -1.35, openings: arches });
  b.cylinder("bone", 6, 46, [74, 0, -128], { top: 5.4 });
  b.cylinder("terracotta", 7.4, 9, [74, 46, -128], { top: 0.01 });
  b.box("terracotta", [16, 24, 16], [-62, 0, -150]);
  b.geometry("ochre", new IcosahedronGeometry(13, 6), [42, 13, -104]);
  return b.finish();
}

const desert = () => {
  const s = new Shape();
  s.moveTo(-600, -600).lineTo(600, -600).lineTo(600, 600).lineTo(-600, 600).closePath();
  const hole = new Path();
  // Shape space is x, -z once laid flat.
  hole.moveTo(-34.4, -42.4).lineTo(-34.4, 31.9).lineTo(34.4, 31.9).lineTo(34.4, -42.4).closePath();
  s.holes.push(hole);
  return s;
};

function Canopy() {
  const sway = useRef<Group>(null);
  const geometry = useMemo(() => {
    const b = new Builder();
    const blobs: [number, number, number, number][] = [
      [0, 0.5, 0, 1.55], [1.15, 0.1, 0.35, 1.1], [-1.1, 0.2, -0.3, 1.2], [0.2, 0, 1.15, 1.05],
      [-0.35, 0.1, -1.2, 1.05], [0.5, 1.35, -0.2, 1.0], [-0.6, 1.1, 0.55, 0.95],
    ];
    const v = new Vector3();
    for (const [x, y, z, r] of blobs) {
      const g = new IcosahedronGeometry(r, 5);
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) {
        v.fromBufferAttribute(p, i);
        const k = 1 + 0.05 * Math.sin(v.x * 7 + x * 3) * Math.sin(v.y * 8 + 1) * Math.sin(v.z * 7 + z);
        p.setXYZ(i, v.x * k, v.y * k * 0.86, v.z * k);
      }
      b.geometry("leaf", g, [x, y, z]);
    }
    return b.finish().meshes[0].geometry;
  }, []);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    if (sway.current) sway.current.rotation.set(Math.sin(t * 0.7) * 0.012, 0, Math.sin(t * 0.53 + 1) * 0.016);
  });
  return (
    <group ref={sway} position={[TREE[0], 3.9, TREE[2]]}>
      <mesh geometry={geometry} material={mat("leaf")} castShadow receiveShadow />
    </group>
  );
}

/** A statue that isn't there, with a shadow that is. Baked into one mesh, since it never moves. */
function Statue() {
  const parts = useRef<Group>(null);
  const [baked, setBaked] = useState<BufferGeometry | null>(null);
  useEffect(() => {
    const root = parts.current;
    if (!root) return;
    root.updateWorldMatrix(true, true);
    const inverse = root.matrixWorld.clone().invert();
    const list: BufferGeometry[] = [];
    root.traverse((o) => {
      if (!(o instanceof Mesh)) return;
      const g = (o.geometry as BufferGeometry).clone();
      for (const key of Object.keys(g.attributes)) if (key !== "position" && key !== "normal") g.deleteAttribute(key);
      list.push(g.applyMatrix4(inverse.clone().multiply(o.matrixWorld)));
    });
    setBaked(mergeGeometries(list));
  }, []);
  return (
    <group position={[PLINTH[0], 3.4, PLINTH[2]]} rotation-y={0.25} scale={2.1}>
      {baked ? (
        <mesh geometry={baked} castShadow>
          <meshBasicMaterial colorWrite={false} depthWrite={false} />
        </mesh>
      ) : (
        <group ref={parts}>
          <Figure look={GHOST} ghost />
        </group>
      )}
    </group>
  );
}

export function Forecourt({ reflection }: { reflection: number }) {
  const near = useMemo(build, []);
  const far = useMemo(buildDistance, []);
  const sand = useMemo(desert, []);
  const [px, , pz] = PLINTH;

  useInteractable({
    id: "plinth",
    name: I.plinth.name,
    interactionLabel: I.plinth.label,
    interactionDistance: I.plinth.distance,
    position: [px, 1.4, pz + 1.8],
    front: [0, 1],
    canInteract: () => true,
    interact: () => read("plinth"),
  });
  useInteractable({
    id: "bench",
    name: I.bench.name,
    interactionLabel: I.bench.label,
    interactionDistance: I.bench.distance,
    position: [BENCH[0], 0.5, BENCH[2]],
    canInteract: () => true,
    // Hips sit 0.92 above the feet, so the feet go below ground level.
    interact: () => sit({ position: [BENCH[0] + 0.08, -0.38, BENCH[2]], yaw: Math.PI / 2 }),
  });

  return (
    <>
      <mesh rotation-x={-Math.PI / 2} position-y={-0.06} material={mat("sand")} receiveShadow>
        <shapeGeometry args={[sand]} />
      </mesh>
      <Structure of={near} />
      <Structure of={far} />
      <Canopy />
      <Water
        size={[POOL.x * 2, POOL.z1 - POOL.z0]}
        position={[0, -0.07, (POOL.z0 + POOL.z1) / 2]}
        resolution={reflection}
      />
      <Statue />
      <Sign position={[px, 1.79, pz + 1.85]} size={0.085} width={1.3} align="center" anchorY="middle" medium>
        {documents.plinth.title}
      </Sign>
      <group position={[STAIR.x, STAIR_TOP + 0.012, STAIR_END - 1.3]} rotation-x={-Math.PI / 2}>
        <Sign position={[0, 0, 0]} size={0.17} align="center" anchorY="middle" medium>
          That was all of them.
        </Sign>
      </group>
    </>
  );
}
