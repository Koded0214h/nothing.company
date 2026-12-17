"use client";
import { useFrame, useThree } from "@react-three/fiber";
import gsap from "gsap";
import { useEffect, useMemo, useRef } from "react";
import { AdditiveBlending, BufferAttribute, BufferGeometry, Group, Matrix4, Points, Scene, ShaderMaterial, Vector3, type Object3D } from "three";
import type { Assets } from "./assets";
import { BLOCKS, COLOSSI, COLOSSUS, HALL, MACHINE, SLOT, SUN, faceAxes, FACES, type Block } from "./room.ts";
import { walker } from "./path";
import { tasks } from "./script";
import { calm, release } from "./scroll";
import { opening, useFilm } from "./state";

/**
 * The hall drawn in dust while it loads. Each piece gathers itself out of the air when its file arrives, a little apart
 * from the others. When everything is here the pieces are put together, the camera goes in, and the dust becomes stone.
 */

const shared = { uTime: { value: 0 }, uPixel: { value: 900 }, uFront: { value: 1e5 }, uWarm: { value: 0 }, uAll: { value: 1 } };
/** Seen from far away the grains are tiny, so they burn brighter until the camera goes in. */
const FAR = 3.2;

function dust() {
  return new ShaderMaterial({
    transparent: true, depthTest: false, depthWrite: false, blending: AdditiveBlending,
    uniforms: { ...shared, uIn: { value: 0 }, uHit: { value: 0 }, uGain: { value: 1 } },
    vertexShader: /* glsl */ `
      attribute vec4 seed;
      uniform float uTime, uPixel, uFront, uWarm, uIn, uHit, uGain, uAll;
      varying vec3 vC;
      void main() {
        // Every grain sets off at its own moment.
        float a = clamp(uIn * 1.6 - seed.w * 0.6, 0.0, 1.0);
        float away = pow(1.0 - a, 3.0);
        vec4 w = modelMatrix * vec4(position, 1.0);
        vec3 n = mat3(modelMatrix) * normal;
        float line = 1.0 - step(0.01, dot(n, n));
        n = line > 0.5 ? vec3(0.0) : normalize(n);
        vec3 off = seed.xyz - 0.5;
        float turn = away * (2.0 + seed.w * 3.0);
        off.xz = mat2(cos(turn), -sin(turn), sin(turn), cos(turn)) * off.xz;
        w.xyz += off * vec3(34.0, 22.0, 34.0) * away + off * uHit * 1.6;
        w.xyz += sin(uTime * vec3(0.7, 0.9, 0.6) + seed.xyz * 60.0) * 0.016;
        vec3 eye = cameraPosition - w.xyz;
        float far = length(eye);
        // Only the sides facing us, so the near walls stand open like a doll's house.
        float solid = mix(smoothstep(-0.05, 0.3, dot(n, eye / far)), 0.55, line);
        vec3 toSlot = vec3(0.0, 7.0, ${HALL.far.toFixed(1)}) - w.xyz;
        float lit = max(dot(n, normalize(toSlot)), 0.0) * 14.0 / (length(toSlot) + 10.0) + line * 0.22;
        vec3 c = vec3(0.50, 0.55, 0.63) * (0.2 + 0.28 * max(n.y, 0.0) + line * 0.25) + mix(vec3(0.4), vec3(1.0, 0.66, 0.36) * 1.5, uWarm) * lit;
        // Where the real picture has reached, the dust has done its work.
        float burn = exp(-pow((far - uFront) * 0.55, 2.0));
        float left = smoothstep(uFront + 0.6, uFront - 1.2, far);
        c = c * left + vec3(1.0, 0.6, 0.3) * burn * 0.8;
        float size = uPixel * (0.028 + 0.03 * seed.x) / far;
        vC = c * (solid * 0.94 + 0.06) * uGain * uAll * smoothstep(0.0, 0.25, a) * min(1.0, size * size) * smoothstep(0.4, 2.5, far) * (0.75 + 0.5 * seed.y);
        gl_PointSize = clamp(size * (1.0 + burn * 0.8), 1.0, 3.5);
        gl_Position = projectionMatrix * viewMatrix * w;
        if (dot(vC, vC) < 0.00002) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      }`,
    fragmentShader: "varying vec3 vC; void main() { float r = length(gl_PointCoord - 0.5); gl_FragColor = vec4(vC * smoothstep(0.6, 0.3, r), 1.0); }",
  });
}

const random = (() => {
  let s = 77;
  return () => ((s = (s * 16807) % 2147483647) / 2147483647);
})();

/** A cloud of grains being collected: positions and normals. */
type Grains = { p: number[]; n: number[] };
const grains = (): Grains => ({ p: [], n: [] });

const A = new Vector3();
const B = new Vector3();
const C = new Vector3();
const N = new Vector3();
/** Scatters grains evenly over a mesh. */
function over(g: BufferGeometry, count: number, into: Grains, place?: Matrix4) {
  const { position, normal } = g.attributes;
  const index = g.index!;
  const n = index.count / 3;
  const sum = new Float32Array(n);
  let all = 0;
  for (let i = 0; i < n; i++) {
    A.fromBufferAttribute(position, index.getX(i * 3));
    B.fromBufferAttribute(position, index.getX(i * 3 + 1)).sub(A);
    C.fromBufferAttribute(position, index.getX(i * 3 + 2)).sub(A);
    sum[i] = all += B.cross(C).length();
  }
  for (let k = 0; k < count; k++) {
    const want = random() * all;
    let lo = 0;
    let hi = n - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (sum[mid] < want) lo = mid + 1;
      else hi = mid;
    }
    let u = random();
    let v = random();
    if (u + v > 1) [u, v] = [1 - u, 1 - v];
    A.fromBufferAttribute(position, index.getX(lo * 3)).multiplyScalar(1 - u - v);
    A.addScaledVector(B.fromBufferAttribute(position, index.getX(lo * 3 + 1)), u).addScaledVector(C.fromBufferAttribute(position, index.getX(lo * 3 + 2)), v);
    N.fromBufferAttribute(normal, index.getX(lo * 3));
    if (place) {
      A.applyMatrix4(place);
      N.transformDirection(place);
    }
    into.p.push(A.x, A.y, A.z);
    into.n.push(N.x, N.y, N.z);
  }
}

/** Grains over the faces of boxes, by area, or along their edges. */
function boxes(list: Block[], perMetre: number, into: Grains, edges: boolean) {
  for (const b of list) {
    const size = b.max.map((v, i) => v - b.min[i]);
    if (edges) {
      for (let a = 0; a < 3; a++) {
        const [u, v] = [(a + 1) % 3, (a + 2) % 3];
        for (const s of [0, 1])
          for (const t of [0, 1])
            for (let k = 0; k < size[a] * perMetre; k++) {
              const p = [0, 0, 0];
              p[a] = b.min[a] + random() * size[a];
              p[u] = s ? b.max[u] : b.min[u];
              p[v] = t ? b.max[v] : b.min[v];
              into.p.push(...p);
              into.n.push(0, 0, 0);
            }
      }
      continue;
    }
    for (const face of FACES) {
      if (b.skip?.includes(face)) continue;
      const { n, s, a, b: bb } = faceAxes(face);
      for (let k = 0; k < size[a] * size[bb] * perMetre; k++) {
        const p = [0, 0, 0];
        p[n] = s > 0 ? b.max[n] : b.min[n];
        p[a] = b.min[a] + random() * size[a];
        p[bb] = b.min[bb] + random() * size[bb];
        const d = [0, 0, 0];
        d[n] = s;
        into.p.push(...p);
        into.n.push(...d);
      }
    }
  }
}

type Side = "floor" | "left" | "right" | "far" | "near" | "roof";
const side = (b: Block): Side =>
  b.surface !== "wall" ? "floor" : b.min[1] >= HALL.height ? "roof" : b.min[2] >= HALL.near ? "near" : b.max[2] <= HALL.far && Math.min(Math.abs(b.min[0]), Math.abs(b.max[0])) <= SLOT.half ? "far" : b.min[0] < 0 ? "left" : "right";
const SIDES: Side[] = ["floor", "left", "right", "far", "near", "roof"];
/** Where each part waits before it is put in place. */
const APART: Record<Side, [number, number, number]> = { floor: [0, -4.5, 0], left: [-6, 0, 0], right: [6, 0, 0], far: [0, 0, -7], near: [0, 0, 7], roof: [0, 8, 0] };

type Piece = { group: Group; material: ShaderMaterial };
export type Arrival = "walls" | "floor" | "light" | "giants" | "machine" | "traveller" | "vault";
const ORDER: Arrival[] = ["floor", "walls", "light", "giants", "machine", "traveller", "vault"];
const NEEDS: Record<Arrival, (keyof Assets)[]> = {
  floor: ["floorColor", "floorDetail"], walls: ["wallColor", "wallDetail"], light: ["light", "sky"], giants: ["colossi"],
  machine: ["machine", "metal"], traveller: ["traveller"], vault: ["relics", "artifacts"],
};

function build(assets: Assets) {
  const scene = new Scene();
  const few = innerWidth < 700 || matchMedia("(pointer: coarse)").matches ? 0.5 : 1;
  const home: Record<Side, Group> = {} as Record<Side, Group>;
  for (const s of SIDES) {
    const g = (home[s] = new Group());
    g.position.set(...APART[s]);
    scene.add(g);
  }
  const piece = (cloud: Grains, parent: Object3D = scene): Piece => {
    const g = new BufferGeometry();
    const n = cloud.p.length / 3;
    const seed = new Float32Array(n * 4);
    for (let i = 0; i < n * 4; i++) seed[i] = random();
    g.setAttribute("position", new BufferAttribute(new Float32Array(cloud.p), 3));
    g.setAttribute("normal", new BufferAttribute(new Float32Array(cloud.n), 3));
    g.setAttribute("seed", new BufferAttribute(seed, 4));
    const material = dust();
    const points = new Points(g, material);
    points.frustumCulled = false;
    const group = new Group().add(points);
    parent.add(group);
    return { group, material };
  };
  const appear = (list: Piece[], time = 1.9, gap = 0.05) => {
    gsap.to(list.map((x) => x.material.uniforms.uIn), { value: 1, duration: calm() ? 0.01 : time, ease: "power1.out", stagger: calm() ? 0 : gap });
    return list;
  };
  const walls = (which: Side[], density: number, edges: boolean) =>
    which.map((s) => {
      const cloud = grains();
      boxes(BLOCKS.filter((b) => side(b) === s), density * few, cloud, edges);
      return piece(cloud, home[s]);
    });

  const giants: Piece[] = [];
  const machine: Record<string, Piece> = {};
  const extra: Piece[] = [];
  let traveller: Piece | null = null;

  const make: Record<Arrival | "start", () => void> = {
    start: () => void appear(walls(SIDES, 13, true), 2.4, 0.12),
    floor: () => void appear(walls(["floor"], 40, false)),
    walls: () => void appear(walls(["left", "right", "far", "near", "roof"], 22, false), 2.1, 0.09),
    light: () => {
      gsap.to(shared.uWarm, { value: 1, duration: 1.8, ease: "power2.out" });
      // The blade of sun that comes through the slot.
      const cloud = grains();
      for (let i = 0; i < 9000 * few; i++) {
        const z = HALL.far + random() * 46;
        const k = (z - HALL.far) / -SUN[2];
        const y = random() * 15 - k * SUN[1];
        if (y < 0) continue;
        cloud.p.push((random() - 0.5) * SLOT.half * 2 - k * SUN[0], y, z);
        cloud.n.push(0, 0, 0);
      }
      const sun = piece(cloud);
      sun.material.uniforms.uGain.value = 1.5;
      extra.push(...appear([sun], 2.2));
    },
    giants: () => {
      for (const { part, at, turn } of COLOSSI) {
        const cloud = grains();
        over(assets.colossi[part], 5200 * few, cloud, new Matrix4().makeScale(COLOSSUS, COLOSSUS, COLOSSUS));
        const x = piece(cloud);
        x.group.position.set(at[0] + Math.sign(at[0]) * 3.2, at[1] + 3.4, at[2]);
        x.group.rotation.y = turn;
        x.material.uniforms.uGain.value = 1.25;
        giants.push(x);
      }
      appear(giants, 1.7, 0.06);
    },
    machine: () => {
      const g = assets.machine;
      // Laid out along its axis, like a drawing of how it goes together.
      const set = (name: string, list: BufferGeometry[], count: number, z: number, y = 0) => {
        const cloud = grains();
        for (const x of list) over(x, (count * few) / list.length, cloud);
        const x = (machine[name] = piece(cloud));
        x.group.position.set(MACHINE[0], MACHINE[1] + y + 2.2, MACHINE[2] + z);
        x.group.userData.y = MACHINE[1] + y;
        x.material.uniforms.uGain.value = 1.5;
      };
      set("halo", [g.halo], 6500, -4.4, 1.55);
      set("claws", [g.claws], 3000, 0);
      set("ring", [g.ring, g.teeth], 8000, 2.6);
      set("middle", [g.middle], 4000, 4.8);
      set("inner", [g.inner], 3000, 6.6);
      const cube = grains();
      boxes([{ min: [-0.5, -0.5, -0.5], max: [0.5, 0.5, 0.5], surface: "wall" }], 190 * few, cube, true);
      const c = (machine.cube = piece(cube));
      c.group.position.set(MACHINE[0], MACHINE[1] + 2.2, MACHINE[2] + 8.4);
      c.group.userData.y = MACHINE[1];
      c.material.uniforms.uGain.value = 2;
      appear(Object.values(machine), 1.7, 0.09);
      if (!calm()) gsap.fromTo(machine.ring.group.rotation, { z: Math.PI }, { z: 0.6, duration: 9, ease: "none" });
    },
    traveller: () => {
      const g = assets.traveller;
      const cloud = grains();
      over(g.cloak, 5200 * few, cloud);
      over(g.mantle, 3200 * few, cloud);
      over(g.body, 1200 * few, cloud);
      traveller = piece(cloud);
      walker(0, traveller.group.position);
      traveller.group.position.y = 3;
      traveller.material.uniforms.uGain.value = 0.42;
      appear([traveller], 1.6);
    },
    vault: () => {
      // Shown once, then shut away in the cube.
      const list: [BufferGeometry, number, number, number][] = [
        [assets.artifacts.brain, -4.6, 3.4, 2.2], [assets.relics.heart, 0, 3.2, 0.15], [assets.artifacts.eye_white, 4.6, 2.9, 0.3],
      ];
      for (const [g, x, size, turn] of list) {
        const cloud = grains();
        over(g, 5200 * few, cloud);
        const one = piece(cloud);
        one.group.position.set(MACHINE[0] + x, 9.6, MACHINE[2] + 4);
        one.group.scale.setScalar(size);
        one.group.rotation.y = turn;
        one.material.uniforms.uGain.value = 1.5;
        one.group.userData.packed = true;
        extra.push(one);
      }
      const three = extra.filter((x) => x.group.userData.packed);
      appear(three, 1.6, 0.12);
      if (!calm()) gsap.to(three.map((x) => x.group.rotation), { y: "+=1.1", duration: 8, ease: "none" });
    },
  };

  /** Puts it all together. Furthest first, the traveller last. */
  const assemble = () => {
    const t = gsap.timeline();
    const hit = (x: Piece, when: string | number) => t.fromTo(x.material.uniforms.uHit, { value: 0.55 }, { value: 0, duration: 0.9, ease: "power3.out", immediateRender: false }, when);
    const into = { duration: 1.15, ease: "power4.inOut" };
    t.to(home.floor.position, { y: 0, ...into }, 0)
      .to([home.left.position, home.right.position], { x: 0, ...into }, 0.1)
      .to([home.far.position, home.near.position], { z: 0, ...into }, 0.2)
      .to(home.roof.position, { y: 0, ...into, duration: 1.3 }, 0.3);
    [...giants].reverse().forEach((x, i) => {
      const at = COLOSSI[giants.length - 1 - i].at;
      const when = 0.35 + Math.floor(i / 2) * 0.12;
      t.to(x.group.position, { x: at[0], y: at[1], duration: 0.85, ease: "power4.in" }, when);
      hit(x, when + 0.85);
    });
    Object.values(machine).forEach((x, i) => {
      gsap.killTweensOf(x.group.rotation);
      const z = x === machine.halo ? MACHINE[2] - 1.9 : MACHINE[2];
      t.to(x.group.position, { y: x.group.userData.y, duration: 0.8, ease: "power3.inOut" }, 0.3)
        .to(x.group.position, { z, duration: 0.75, ease: "power3.in" }, 0.75 + i * 0.07)
        .to(x.group.rotation, { x: x === machine.middle ? 0.3 : x === machine.inner ? -0.5 : 0, y: x === machine.middle ? 0.2 : x === machine.inner ? 0.5 : 0, z: 0, duration: 1.2, ease: "power3.inOut" }, 0.5);
      hit(x, 1.5 + i * 0.07);
    });
    for (const x of extra.filter((e) => e.group.userData.packed)) {
      gsap.killTweensOf(x.group.rotation);
      t.to(x.group.position, { x: MACHINE[0], y: MACHINE[1], z: MACHINE[2], duration: 1.15, ease: "power3.in" }, 0.55)
        .to(x.group.scale, { x: 0.02, y: 0.02, z: 0.02, duration: 1.15, ease: "power2.in" }, 0.55)
        .to(x.material.uniforms.uGain, { value: 0, duration: 0.2 }, 1.6);
    }
    if (traveller) {
      t.to(traveller.group.position, { y: 0, duration: 1, ease: "power3.in" }, 1.1);
      hit(traveller, 2.1);
    }
    return t;
  };
  const dispose = () => scene.traverse((o) => {
    if (!(o instanceof Points)) return;
    gsap.killTweensOf([o.material.uniforms.uIn, o.material.uniforms.uHit, o.parent!.rotation]);
    o.geometry.dispose();
    o.material.dispose();
  });
  return { scene, make, assemble, dispose };
}

/** `arrived` collects the files that are here. `warm` is true once the real picture can be drawn without a hitch. */
export function Draft({ assets, arrived, warm }: { assets: Assets; arrived: Set<keyof Assets>; warm: { current: boolean } }) {
  const { gl, camera } = useThree();
  const draft = useMemo(() => build(assets), [assets]);
  const s = useRef({ shown: 0, wait: 0, going: false });

  useEffect(() => {
    Object.assign(opening, { real: false, front: 1e5, fly: calm() ? 1 : 0, done: false });
    shared.uFront.value = 1e5;
    shared.uWarm.value = 0;
    shared.uAll.value = calm() ? 1 : FAR;
    s.current = { shown: 0, wait: 0.5, going: false };
    draft.make.start();
    useFilm.setState({ task: tasks.start });
    return () => draft.dispose();
  }, [draft]);

  useEffect(() => {
    // Nobody likes being made to wait twice: trying to scroll hurries the opening along.
    const hurry = () => line.current?.timeScale(2.4);
    for (const e of ["wheel", "touchmove", "keydown"] as const) window.addEventListener(e, hurry, { passive: true });
    return () => {
      for (const e of ["wheel", "touchmove", "keydown"] as const) window.removeEventListener(e, hurry);
      line.current?.kill();
    };
  }, []);
  const line = useRef<gsap.core.Timeline | null>(null);

  const play = () => {
    useFilm.setState({ open: true, loaded: 1 });
    const t = (line.current = gsap.timeline({
      onComplete: () => {
        Object.assign(opening, { front: 0, fly: 1, done: true });
        useFilm.setState({ ready: true });
        release();
      },
    }));
    if (calm()) {
      // No flying about. The drawing simply gives way to the picture.
      draft.assemble().progress(1);
      t.to(shared.uAll, { value: 0, duration: 0.6 }).set(opening, { front: 0 }, 0.3);
      return;
    }
    t.add(draft.assemble(), 0.15)
      .to(opening, { fly: 1, duration: 3.5, ease: "power3.inOut" }, 0.75)
      .to(shared.uAll, { value: 1.15, duration: 2.2, ease: "power2.inOut" }, 1.2)
      // First the sky in the slot, then the hall, coming towards you.
      .set(opening, { front: 330 }, 2.85)
      .to(opening, { front: 62, duration: 0.3, ease: "power1.in" }, 2.85)
      .to(opening, { front: 5.5, duration: 1.65, ease: "power1.inOut" }, 3.15)
      .to(opening, { front: 0, duration: 0.5, ease: "power1.out" }, 4.8)
      .call(() => useFilm.setState({ ready: true }), undefined, 4.55);
  };

  useFrame((_, rawDt) => {
    if (opening.done) return;
    const q = s.current;
    const dt = Math.min(rawDt, 0.05);
    // One at a time, even if they all came in together: each gets its moment.
    q.wait -= dt;
    if (q.wait <= 0 && q.shown < ORDER.length) {
      const next = ORDER.slice(q.shown).find((x) => NEEDS[x].every((n) => arrived.has(n)));
      if (next) {
        const i = ORDER.indexOf(next);
        ORDER.splice(i, 1);
        ORDER.splice(q.shown++, 0, next);
        draft.make[next]();
        useFilm.setState({ task: tasks[next] });
        q.wait = q.shown === ORDER.length ? 1.2 : 0.32;
      }
    } else if (q.shown === ORDER.length && q.wait <= 0.6 && !warm.current) useFilm.setState({ task: tasks.last });
    if (q.shown === ORDER.length && q.wait <= 0 && warm.current && !q.going) {
      q.going = true;
      play();
    }
  }, -30);

  useFrame(({ clock, size, viewport }) => {
    if (opening.done) return;
    shared.uTime.value = clock.elapsedTime;
    shared.uFront.value = opening.front;
    const fov = "fov" in camera ? (camera.fov as number) : 40;
    shared.uPixel.value = (size.height * viewport.dpr) / (2 * Math.tan((fov * Math.PI) / 360));
    gl.setRenderTarget(null);
    gl.autoClear = !opening.real;
    gl.render(draft.scene, camera);
    gl.autoClear = true;
  }, 2);
  return null;
}
