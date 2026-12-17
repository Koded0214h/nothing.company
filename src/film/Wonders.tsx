"use client";
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import {
  AdditiveBlending, BufferAttribute, Euler, InstancedBufferAttribute, InstancedBufferGeometry, InstancedMesh, Matrix4, Mesh, MeshStandardMaterial, Quaternion, Scene,
  ShaderMaterial, Vector3,
} from "three";
import type { Assets } from "./assets";
import { sunDirection } from "./Hall";
import { overlay } from "./Lens";
import { COLOSSI, COLOSSUS, HALL, MACHINE, SLOT, WELL } from "./room.ts";
import { smooth, walker } from "./path";
import { DIVE, film, nothing } from "./state";

/** Stone lit the way the bake lights the walls: by the slot, the roof opening, and the stripe of sun on the floor. */
export function stone(assets: Assets, scale: number, tint = 1) {
  const m = new MeshStandardMaterial({ color: "#ffffff", roughness: 0.95 });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uColor: { value: assets.wallColor }, uDetail: { value: assets.wallDetail }, uScale: { value: scale }, uTint: { value: tint } });
    s.vertexShader = s.vertexShader
      .replace("#include <common>", "#include <common>\nattribute float open;\nvarying float vOpen;\nvarying vec3 vOwn, vWorld, vOut, vOwnOut;")
      .replace(
        "#include <project_vertex>",
        /* glsl */ `#include <project_vertex>
        vOpen = open;
        vOwn = position;
        vOwnOut = normal;
        mat4 to = modelMatrix;
        #ifdef USE_INSTANCING
          to = to * instanceMatrix;
        #endif
        vWorld = (to * vec4(transformed, 1.0)).xyz;
        vOut = mat3(to) * objectNormal;`,
      );
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying float vOpen;\nvarying vec3 vOwn, vWorld, vOut, vOwnOut;\nuniform sampler2D uColor, uDetail;\nuniform float uScale, uTint;\nvec3 grit;")
      .replace(
        "#include <map_fragment>",
        /* glsl */ `
        vec3 w = pow(abs(normalize(vOwnOut)), vec3(4.0));
        w /= w.x + w.y + w.z;
        vec3 at = vOwn * uScale;
        vec3 scan = texture2D(uColor, at.zy).rgb * w.x + texture2D(uColor, at.xz).rgb * w.y + texture2D(uColor, at.xy).rgb * w.z;
        grit = texture2D(uDetail, at.zy).rgb * w.x + texture2D(uDetail, at.xz).rgb * w.y + texture2D(uDetail, at.xy).rgb * w.z;
        diffuseColor.rgb = scan * uTint * mix(0.55, 1.0, vOpen);`,
      )
      .replace(
        "#include <lights_fragment_maps>",
        /* glsl */ `
        vec3 out_ = normalize(normalize(vOut) + (grit.r - 0.5) * 0.5 * vec3(1.0, 0.0, 0.0) + (grit.g - 0.5) * 0.5 * vec3(0.0, 1.0, 0.0));
        vec3 toSlot = vec3(0.0, clamp(vWorld.y + 1.0, 1.0, 15.0), ${HALL.far.toFixed(1)}) - vWorld;
        vec3 toWell = vec3(0.0, ${(HALL.height + 1).toFixed(1)}, ${((WELL.z0 + WELL.z1) / 2).toFixed(1)}) - vWorld;
        vec3 toFloor = vec3(0.0, 0.0, vWorld.z - 1.5) - vWorld;
        float a = length(toSlot), b = length(toWell), c = length(toFloor);
        irradiance += vOpen * (
          vec3(1.0, 0.74, 0.52) * max(dot(out_, toSlot / a) + 0.12, 0.0) * 44.0 / (a * a + 60.0)
          + vec3(0.72, 0.86, 1.0) * max(dot(out_, toWell / b) + 0.1, 0.0) * 40.0 / (b * b + 60.0)
          + vec3(1.0, 0.66, 0.42) * max(dot(out_, toFloor / c) + 0.2, 0.0) * 2.4 / (c + 1.0)
          + vec3(0.05, 0.052, 0.058));`,
      );
  };
  m.customProgramCacheKey = () => "film-stone";
  return m;
}

/** Ten giants along the walls. The company has taken one thing from each. */
export function Colossi({ assets }: { assets: Assets }) {
  const m = useMemo(() => stone(assets, 1.5, 1.15), [assets]);
  return COLOSSI.map(({ part, at, turn }, i) => (
    <mesh key={i} geometry={assets.colossi[part]} material={m} position={at} rotation-y={turn} scale={COLOSSUS} receiveShadow />
  ));
}

const noise = (() => {
  let s = 11;
  return () => ((s = (s * 16807) % 2147483647) / 2147483647);
})();

type Stone = { x: number; z: number; size: number; high: number; seed: number; spin: Vector3; ring: number; angle: number };

/** Rubble that forgets its weight as the traveller comes near, and circles the void once there is one. */
export function Rubble({ assets }: { assets: Assets }) {
  const m = useMemo(() => stone(assets, 1.2, 1), [assets]);
  const meshes = useRef<(InstancedMesh | null)[]>([]);
  const list = useMemo(
    () =>
      Array.from({ length: 4 }, () =>
        Array.from({ length: 34 }, (): Stone => {
          const side = noise() > 0.5 ? 1 : -1;
          const size = 0.12 + noise() ** 3 * 1.35;
          return {
            x: side * (1.9 + size * 0.4 + noise() * 2.6), z: -2 - noise() * 38, size, high: 0.5 + noise() ** 1.4 * 7.5, seed: noise() * 100,
            spin: new Vector3(noise() - 0.5, noise() - 0.5, noise() - 0.5).multiplyScalar(0.5), ring: 2.1 + noise() * 2.6, angle: noise() * Math.PI * 2,
          };
        }),
      ),
    [],
  );
  const t = useMemo(() => ({ m: new Matrix4(), p: new Vector3(), q: new Quaternion(), e: new Euler(), s: new Vector3(), at: new Vector3(), pull: 0 }), []);
  useFrame(({ clock }, rawDt) => {
    const time = clock.elapsedTime;
    walker(film.p, t.at);
    t.pull += (smooth(0.12, 0.4, nothing.radius) - t.pull) * (1 - Math.exp(-Math.min(rawDt, 0.05) * 0.9));
    list.forEach((stones, k) => {
      const mesh = meshes.current[k];
      if (!mesh) return;
      mesh.visible = film.v <= DIVE;
      stones.forEach((s, i) => {
        // Lets go of the floor when the traveller is about nine metres away.
        const up = smooth(-10, 2, s.z - t.at.z + 1);
        const bob = Math.sin(time * 0.35 + s.seed) * 0.16 * up;
        t.p.set(s.x, s.size * 0.17 + up * s.high + bob, s.z);
        const near = smooth(13, 5, Math.abs(s.z - MACHINE[2])) * t.pull;
        if (near > 0) {
          const a = s.angle + time * (0.5 / s.ring);
          const r = s.ring * 0.62 + nothing.radius * 1.2;
          const tilt = Math.sin(s.seed) * 0.5;
          t.s.set(nothing.at.x + Math.cos(a) * r, nothing.at.y + Math.sin(a) * r * Math.cos(tilt) * 0.95, nothing.at.z - 0.6 + Math.sin(a) * r * Math.sin(tilt));
          t.p.lerp(t.s, near);
        }
        t.e.set(s.seed + up * time * s.spin.x, s.seed * 2 + up * time * s.spin.y, s.seed * 3 + up * time * s.spin.z);
        const size = s.size * (1 - near * 0.45);
        mesh.setMatrixAt(i, t.m.compose(t.p, t.q.setFromEuler(t.e), t.s.setScalar(size)));
      });
      mesh.instanceMatrix.needsUpdate = true;
    });
  }, -10);
  return list.map((stones, k) => (
    <instancedMesh key={k} ref={(x) => void (meshes.current[k] = x)} args={[assets.machine[`stone${k}`], m, stones.length]} frustumCulled={false} castShadow receiveShadow />
  ));
}

/** Rain through the open roof. When the machine takes everything from the cube, it stops where it is. */
export function Rain() {
  const [g, m] = useMemo(() => {
    const n = 2200;
    const geo = new InstancedBufferGeometry();
    geo.instanceCount = n;
    geo.setAttribute("position", new BufferAttribute(new Float32Array([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0]), 3));
    geo.setIndex([0, 1, 2, 0, 2, 3]);
    const seat = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) {
      // Half of it under the roof opening, the rest anywhere.
      const well = i % 2 === 0;
      seat.set([(noise() - 0.5) * (well ? 5 : 9.4), noise(), well ? -30 + (noise() - 0.5) * 7 : -43 + noise() * 46, noise()], i * 4);
    }
    geo.setAttribute("seat", new InstancedBufferAttribute(seat, 4));
    const mat = new ShaderMaterial({
      transparent: true, depthWrite: false, depthTest: false, blending: AdditiveBlending,
      uniforms: { uRain: { value: 0 }, uPour: { value: 1 }, uSun: { value: sunDirection }, uPixel: { value: 0.001 }, tDepth: overlay.depth, uSize: overlay.size },
      vertexShader: /* glsl */ `
        attribute vec4 seat;
        uniform float uRain, uPour, uPixel;
        uniform vec3 uSun;
        varying vec3 vC;
        varying vec2 vAt;
        void main() {
          float fall = fract(seat.y + uRain * (0.34 + seat.w * 0.12));
          float y = (1.0 - fall) * ${HALL.height.toFixed(1)};
          // Streaks while it falls, hanging drops once it has stopped.
          float len = 0.03 + (0.34 + seat.w * 0.3) * uPour;
          vec3 p = vec3(seat.x, y, seat.z);
          vec4 v = viewMatrix * vec4(p, 1.0);
          float w = max(0.0022, uPixel * -v.z * 0.55);
          vec3 up = (viewMatrix * vec4(0.0, len, 0.0, 0.0)).xyz;
          v.xyz += up * position.y + vec3(position.x * w, 0.0, 0.0);
          vec3 q = p + uSun * ((${HALL.far.toFixed(1)} - p.z) / uSun.z);
          float lit = smoothstep(${(SLOT.half + 0.12).toFixed(2)}, ${(SLOT.half - 0.1).toFixed(2)}, abs(q.x)) * step(q.y, ${HALL.height.toFixed(1)});
          float well = smoothstep(3.6, 1.0, abs(p.x)) * smoothstep(4.6, 1.5, abs(p.z + 30.0)) * (0.25 + 0.75 * y / ${HALL.height.toFixed(1)});
          vC = vec3(1.0, 0.7, 0.42) * (lit * 1.5 + 0.035) + vec3(0.6, 0.78, 1.0) * (well * 0.42 + 0.02);
          vC *= 0.0022 / w * smoothstep(0.8, 2.5, -v.z) * smoothstep(0.0, 0.08, fall) * mix(1.7, 1.0, uPour) * 1.5 * exp(v.z * 0.035);
          vAt = vec2(position.x, position.y);
          gl_Position = projectionMatrix * v;
        }`,
      fragmentShader: "varying vec3 vC; varying vec2 vAt; uniform sampler2D tDepth; uniform vec2 uSize; void main() { if (texture2D(tDepth, gl_FragCoord.xy / uSize).r < gl_FragCoord.z) discard; gl_FragColor = vec4(vC * (1.0 - vAt.x * vAt.x) * smoothstep(0.0, 0.8, vAt.y) * smoothstep(1.0, 0.9, vAt.y), 1.0); }",
    });
    return [geo, mat];
  }, []);
  useFrame(({ size, viewport, camera }) => {
    m.uniforms.uRain.value = film.rain;
    m.uniforms.uPour.value = film.pour;
    const fov = "fov" in camera ? (camera.fov as number) : 40;
    m.uniforms.uPixel.value = (2 * Math.tan((fov * Math.PI) / 360)) / (size.height * viewport.dpr);
  });
  useEffect(() => {
    const drops = new Mesh(g, m);
    drops.frustumCulled = false;
    overlay.scene = new Scene().add(drops);
    return () => void (overlay.scene = null);
  }, [g, m]);
  return null;
}
