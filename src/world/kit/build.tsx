"use client";
import { CuboidCollider, CylinderCollider, RigidBody } from "@react-three/rapier";
import {
  BoxGeometry,
  BufferGeometry,
  CylinderGeometry,
  Euler,
  ExtrudeGeometry,
  Matrix4,
  Path,
  Quaternion,
  Shape,
  Vector3,
} from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { mat, type Paint } from "./materials";
import { wallBoxes, type WallSpec } from "./wall";

type V3 = [number, number, number];
type Solid =
  | { kind: "box"; half: V3; position: V3; rotation: V3 }
  | { kind: "cylinder"; half: number; radius: number; position: V3 };

function wallGeometry({ size: [w, h, t], openings = [] }: WallSpec) {
  const shape = new Shape();
  const top = (p: Path, o: { x: number; y: number; w: number; h: number; arch?: boolean }, reverse: boolean) => {
    const r = o.w / 2;
    const y = o.arch ? o.y + o.h - r : o.y + o.h;
    const [a, b] = reverse ? [o.x + r, o.x - r] : [o.x - r, o.x + r];
    p.lineTo(a, y);
    if (o.arch) p.absarc(o.x, y, r, reverse ? 0 : Math.PI, reverse ? Math.PI : 0, !reverse ? true : false);
    else p.lineTo(b, y);
  };
  const doors = openings.filter((o) => o.y === 0).sort((a, b) => a.x - b.x);
  shape.moveTo(-w / 2, 0);
  for (const o of doors) {
    shape.lineTo(o.x - o.w / 2, 0);
    top(shape, o, false);
    shape.lineTo(o.x + o.w / 2, 0);
  }
  shape.lineTo(w / 2, 0);
  shape.lineTo(w / 2, h);
  shape.lineTo(-w / 2, h);
  shape.closePath();
  for (const o of openings.filter((o) => o.y > 0)) {
    const hole = new Path();
    hole.moveTo(o.x - o.w / 2, o.y);
    hole.lineTo(o.x + o.w / 2, o.y);
    top(hole, o, true);
    hole.closePath();
    shape.holes.push(hole);
  }
  return new ExtrudeGeometry(shape, { depth: t, bevelEnabled: false, curveSegments: 20 }).translate(0, 0, -t / 2);
}

/** Collects static architecture, then draws it as one mesh per colour. */
export class Builder {
  private parts = new Map<Paint, BufferGeometry[]>();
  solids: Solid[] = [];

  geometry(paint: Paint, g: BufferGeometry, position: V3 = [0, 0, 0], rotation: V3 = [0, 0, 0]) {
    let part = g.index ? g.toNonIndexed() : g;
    part.applyMatrix4(
      new Matrix4().compose(new Vector3(...position), new Quaternion().setFromEuler(new Euler(...rotation)), new Vector3(1, 1, 1)),
    );
    for (const key of Object.keys(part.attributes)) if (key !== "position" && key !== "normal") part.deleteAttribute(key);
    part.clearGroups();
    const list = this.parts.get(paint);
    if (list) list.push(part);
    else this.parts.set(paint, [part]);
    return this;
  }

  /** `position` is the centre of the base. */
  box(paint: Paint, size: V3, position: V3, { rotationY = 0, solid = true } = {}) {
    const center: V3 = [position[0], position[1] + size[1] / 2, position[2]];
    this.geometry(paint, new BoxGeometry(...size), center, [0, rotationY, 0]);
    if (solid) this.block(size, position, rotationY);
    return this;
  }

  cylinder(paint: Paint, radius: number, height: number, position: V3, { top = radius, segments = 40, solid = true } = {}) {
    const center: V3 = [position[0], position[1] + height / 2, position[2]];
    this.geometry(paint, new CylinderGeometry(top, radius, height, segments), center);
    if (solid) this.solids.push({ kind: "cylinder", half: height / 2, radius: Math.max(radius, top), position: center });
    return this;
  }

  wall(paint: Paint, spec: WallSpec) {
    const r = spec.rotationY ?? 0;
    this.geometry(paint, wallGeometry(spec), spec.position, [0, r, 0]);
    for (const b of wallBoxes(spec)) {
      const c = new Vector3(...b.center).applyAxisAngle(new Vector3(0, 1, 0), r);
      this.solids.push({
        kind: "box",
        half: [b.size[0] / 2, b.size[1] / 2, b.size[2] / 2],
        position: [c.x + spec.position[0], c.y + spec.position[1], c.z + spec.position[2]],
        rotation: [0, r, 0],
      });
    }
    return this;
  }

  /** Solid but invisible. */
  block(size: V3, position: V3, rotationY = 0) {
    this.solids.push({
      kind: "box",
      half: [size[0] / 2, size[1] / 2, size[2] / 2],
      position: [position[0], position[1] + size[1] / 2, position[2]],
      rotation: [0, rotationY, 0],
    });
    return this;
  }

  finish() {
    const meshes = [...this.parts].map(([paint, list]) => ({ paint, geometry: mergeGeometries(list)! }));
    return { meshes, solids: this.solids };
  }
}

export type Built = ReturnType<Builder["finish"]>;

export function Structure({ of }: { of: Built }) {
  return (
    <>
      {of.meshes.map((m) => (
        <mesh key={m.paint} geometry={m.geometry} material={mat(m.paint)} castShadow receiveShadow />
      ))}
      <RigidBody type="fixed" colliders={false}>
        {of.solids.map((s, i) =>
          s.kind === "box" ? (
            <CuboidCollider key={i} args={s.half} position={s.position} rotation={s.rotation} />
          ) : (
            <CylinderCollider key={i} args={[s.half, s.radius]} position={s.position} />
          ),
        )}
      </RigidBody>
    </>
  );
}
