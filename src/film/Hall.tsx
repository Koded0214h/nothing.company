"use client";
import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import {
  BufferAttribute, BufferGeometry, DirectionalLight, HalfFloatType, LinearFilter, LinearMipmapLinearFilter, Matrix4, Mesh, MeshStandardMaterial,
  PerspectiveCamera, ShaderMaterial, Vector3, WebGLRenderTarget,
} from "three";
import type { Assets } from "./assets";
import { DIVE, film, opening } from "./state";
import { ATLAS, BLOCKS, HALL, SLOT, SUN, SUN_LIGHT, WELL, faceAxes, layout, type Surface } from "./room.ts";

export const sunDirection = new Vector3(...SUN);

/** Objects on this layer are seen by the camera but not by the floor. */
export const NO_MIRROR = 1;

function geometry(surface: (s: Surface) => boolean) {
  const { charts, height } = layout();
  const pos: number[] = [];
  const nor: number[] = [];
  const uv: number[] = [];
  const uv1: number[] = [];
  const index: number[] = [];
  for (const c of charts) {
    const b = BLOCKS[c.block];
    if (!surface(b.surface)) continue;
    const { n, s, a, b: bb } = faceAxes(c.face);
    const start = pos.length / 3;
    for (const [fa, fb] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
      const p = [0, 0, 0];
      p[n] = s > 0 ? b.max[n] : b.min[n];
      p[a] = fa ? b.max[a] : b.min[a];
      p[bb] = fb ? b.max[bb] : b.min[bb];
      pos.push(...p);
      const normal = [0, 0, 0];
      normal[n] = s;
      nor.push(...normal);
      uv.push(p[a], p[bb]);
      uv1.push((c.u + fa * c.w) / ATLAS, (c.v + fb * c.h) / height);
    }
    // Which way round depends on the handedness of the two axes used.
    const flip = (n === 2 ? 1 : -1) * s < 0;
    const turn = flip ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3];
    index.push(...turn.map((i) => i + start));
    if (n === 1 || b.min[1] !== 0) continue;
    // Walls carry on below the floor. Only its reflection can tell: without this,
    // blurring the reflection drags in bright sky from underneath them.
    const low = pos.length / 3;
    for (const i of [0, 1, 1, 0]) {
      const k = start + i;
      const deep = pos.length / 3 - low < 2;
      pos.push(pos[k * 3], deep ? -12 : 0, pos[k * 3 + 2]);
      nor.push(nor[k * 3], nor[k * 3 + 1], nor[k * 3 + 2]);
      uv.push(uv[k * 2], deep ? -12 : 0);
      uv1.push(uv1[k * 2], uv1[k * 2 + 1]);
    }
    index.push(...turn.map((i) => i + low));
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute("normal", new BufferAttribute(new Float32Array(nor), 3));
  g.setAttribute("uv", new BufferAttribute(new Float32Array(uv), 2));
  g.setAttribute("uv1", new BufferAttribute(new Float32Array(uv1), 2));
  g.setIndex(index);
  return g;
}

const COMMON = /* glsl */ `
  varying vec3 vAt;
  varying vec3 vFace;
  uniform sampler2D uColor;
  uniform sampler2D uDetail;
  uniform float uTile;
  float hash(float n) { return fract(sin(n * 91.345) * 47453.5453); }
  float hash2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash2(i), hash2(i + vec2(1, 0)), f.x), mix(hash2(i + vec2(0, 1)), hash2(i + vec2(1, 1)), f.x), f.y);
  }
  float fbm(vec2 p) { return noise(p) * 0.5 + noise(p * 2.1 + 7.0) * 0.27 + noise(p * 4.3 + 3.0) * 0.15 + noise(p * 9.1) * 0.08; }
  vec3 kitDetail;
  /** Rings on the wet floor where drops land. */
  vec2 ripples(vec2 p, float t) {
    vec2 sum = vec2(0.0);
    for (int k = 0; k < 2; k++) {
      vec2 q = p * (k == 0 ? 1.1 : 1.7) + float(k) * 5.3;
      vec2 cell = floor(q);
      float s = hash2(cell + float(k) * 17.0);
      float age = fract(t * (0.22 + s * 0.16) + s * 9.0);
      vec2 d = fract(q) - 0.5 - (vec2(hash2(cell + 3.1), hash2(cell + 8.7)) - 0.5) * 0.5;
      float r = length(d);
      float ring = sin((r - age * 0.42) * 85.0) * smoothstep(0.055, 0.0, abs(r - age * 0.42)) * (1.0 - age) * smoothstep(0.0, 0.06, age);
      sum += d / max(r, 0.001) * ring * smoothstep(0.5, 0.4, r);
    }
    return sum;
  }`;

/** Baked light, scanned concrete, and relief lit from where the light really comes from. */
function concrete(assets: Assets, floor: boolean, mirror?: { texture: { value: unknown }; matrix: { value: Matrix4 }; time: { value: number } }) {
  const m = new MeshStandardMaterial({ color: "#ffffff", roughness: 1, metalness: 0, lightMap: assets.light, lightMapIntensity: 2.4 });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, {
      uColor: { value: floor ? assets.floorColor : assets.wallColor },
      uDetail: { value: floor ? assets.floorDetail : assets.wallDetail },
      uTile: { value: floor ? 3.4 : 2.7 },
      uMirror: mirror?.texture ?? { value: null },
      uMirrorMatrix: mirror?.matrix ?? { value: new Matrix4() },
      uTime: mirror?.time ?? { value: 0 },
    });
    s.vertexShader = s.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vAt;\nvarying vec3 vFace;")
      .replace("#include <project_vertex>", "#include <project_vertex>\nvAt = position;\nvFace = normal;");
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", `#include <common>\n${COMMON}\n${floor ? "uniform sampler2D uMirror;\nuniform mat4 uMirrorMatrix;\nuniform float uTime;" : ""}`)
      .replace(
        "#include <map_fragment>",
        /* glsl */ `
        vec3 face = normalize(vFace);
        vec3 side = abs(face);
        vec2 at = side.y > 0.5 ? vAt.xz : (side.x > 0.5 ? vAt.zy : vAt.xy);
        vec2 st = at / uTile;
        vec2 dx = dFdx(st), dy = dFdy(st);
        // Each lift of concrete is shifted along, so the scan never visibly repeats.
        st.x += hash(floor(st.y) + side.x * 13.0 + side.y * 31.0 + floor(dot(vAt, side) * 0.7) * 5.0) * 7.0;
        vec3 scan = textureGrad(uColor, st, dx, dy).rgb;
        kitDetail = textureGrad(uDetail, st, dx, dy).rgb;
        float big = fbm(at * 0.17 + side.xz * 9.0);
        ${floor ? `
        float cloud = fbm(at * 0.42);
        scan = mix(vec3(dot(scan, vec3(0.333))), scan, 0.7) * mix(0.62, 1.08, cloud) * mix(0.85, 1.1, big);
        ` : `
        // Damp at the foot of the wall, and runs down from the roof.
        float run = fbm(vec2(at.x * 2.6, at.y * 0.09));
        float damp = smoothstep(2.6, 0.0, vAt.y + (big - 0.5) * 3.0) * (1.0 - side.y);
        scan *= mix(0.74, 1.16, big) * mix(1.0, 0.8, smoothstep(0.5, 0.75, run) * (1.0 - side.y)) * mix(1.0, 0.7, damp);
        `}
        diffuseColor.rgb = scan;`,
      )
      .replace(
        "#include <roughnessmap_fragment>",
        floor
          ? "float roughnessFactor = clamp(0.2 + cloud * 0.34 + (kitDetail.b > 0.5 ? kitDetail.b * 2.0 - 1.0 : kitDetail.b * 2.0) * 0.25 - 0.12, 0.12, 0.7);"
          : "float roughnessFactor = clamp((kitDetail.b > 0.5 ? kitDetail.b * 2.0 - 1.0 : kitDetail.b * 2.0) * 1.05, 0.4, 1.0);",
      )
      .replace(
        "#include <normal_fragment_maps>",
        /* glsl */ `
        vec2 bump = (kitDetail.rg * 2.0 - 1.0) * ${floor ? "0.35" : "1.1"};
        ${floor ? "vec2 rings = ripples(vAt.xz, uTime) * smoothstep(22.0, 6.0, distance(cameraPosition, vAt));\n        bump += rings * 0.55;" : ""}
        vec3 tangent = side.x > 0.5 ? vec3(0, 0, 1) : vec3(1, 0, 0);
        vec3 up = side.y > 0.5 ? vec3(0, 0, 1) : vec3(0, 1, 0);
        vec3 relief = normalize(face + tangent * bump.x + up * bump.y);
        normal = normalize((viewMatrix * vec4(relief, 0.0)).xyz);`,
      )
      .replace(
        "#include <lights_fragment_maps>",
        /* glsl */ `
        vec3 baked = texture2D(lightMap, vLightMapUv).rgb * lightMapIntensity;
        baked = mix(vec3(dot(baked, vec3(0.3, 0.55, 0.15))), baked, 0.72);
        // The bake knows how much light arrives; this decides how it rakes across the surface.
        vec3 toSlot = vec3(0.0, clamp(vAt.y, 1.0, 15.0), ${HALL.far.toFixed(1)}) - vAt;
        vec3 toWell = vec3(0.0, ${HALL.height.toFixed(1)}, ${((WELL.z0 + WELL.z1) / 2).toFixed(1)}) - vAt;
        vec3 from = normalize(toSlot / pow(dot(toSlot, toSlot) + 4.0, 1.1) + toWell * 0.8 / pow(dot(toWell, toWell) + 4.0, 1.1));
        float rake = (dot(relief, from) + 0.28) / (max(dot(face, from), 0.0) + 0.28);
        float pit = mix(0.35, 1.0, smoothstep(0.36, 0.52, kitDetail.b));
        irradiance += baked * clamp(rake, 0.15, 2.2) * pit;`,
      );
    if (floor)
      s.fragmentShader = s.fragmentShader.replace(
        "#include <opaque_fragment>",
        /* glsl */ `
        vec4 spot = uMirrorMatrix * vec4(vAt, 1.0);
        vec2 where = spot.xy / spot.w + relief.xz * 0.05 + rings * 0.03;
        vec3 eye = normalize(cameraPosition - vAt);
        float blur = roughnessFactor * 7.0;
        vec3 seen = vec3(0.0);
        // Rough floors smear reflections towards the viewer, so blur further that way.
        for (int i = -3; i <= 3; i++) seen += textureLod(uMirror, where + vec2(0.0, float(i) * roughnessFactor * 0.016), blur).rgb;
        seen /= 7.0;
        float shine = 0.045 + 0.955 * pow(1.0 - max(eye.y, 0.0), 5.0);
        outgoingLight = outgoingLight * (1.0 - shine) + min(seen, vec3(6.0)) * shine * mix(1.0, 0.45, roughnessFactor);
        #include <opaque_fragment>`,
      );
  };
  m.customProgramCacheKey = () => (floor ? "film-floor" : "film-wall");
  return m;
}

/** Renders the hall upside down for the floor to reflect. Blurring comes from mipmaps. */
function useMirror(resolution: number) {
  const mirror = useMemo(() => {
    const target = new WebGLRenderTarget(resolution, Math.round(resolution * 0.5625), {
      type: HalfFloatType, generateMipmaps: true, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter, samples: 0,
    });
    return { target, camera: new PerspectiveCamera(), texture: { value: target.texture as unknown }, matrix: { value: new Matrix4() }, time: { value: 0 } };
  }, [resolution]);
  useEffect(() => () => mirror.target.dispose(), [mirror]);
  return mirror;
}

const unseen = new MeshStandardMaterial({ colorWrite: false, depthWrite: false });
const up = new Vector3();
const aim = new Vector3();

export function Hall({ assets, mirrorSize, shadow }: { assets: Assets; mirrorSize: number; shadow: number }) {
  const mirror = useMirror(mirrorSize);
  const floor = useRef<Mesh>(null);
  const sun = useRef<DirectionalLight>(null);
  const scene = useThree((s) => s.scene);
  const walls = useMemo(() => geometry((s) => s !== "floor"), []);
  const ground = useMemo(() => geometry((s) => s === "floor"), []);
  const wallMaterial = useMemo(() => concrete(assets, false), [assets]);
  const floorMaterial = useMemo(() => concrete(assets, true, mirror), [assets, mirror]);
  const sky = useMemo(
    () =>
      new ShaderMaterial({
        depthWrite: false,
        uniforms: { uSky: { value: assets.sky }, uSun: { value: sunDirection } },
        vertexShader: "varying vec3 vAt; void main() { vAt = (modelMatrix * vec4(position, 1.0)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vAt, 1.0); }",
        fragmentShader: /* glsl */ `
          uniform sampler2D uSky;
          uniform vec3 uSun;
          varying vec3 vAt;
          void main() {
            vec3 d = normalize(vAt - cameraPosition);
            float water = step(d.y, 0.0);
            float ripple = water * 0.02 * sin(d.x * 900.0 + sin(d.y * 4000.0) * 2.0);
            vec3 m = vec3(d.x, abs(d.y) + ripple, d.z);
            vec2 uv = vec2(atan(m.x - uSun.x, -m.z) / 1.5708 + 0.5, clamp((asin(clamp(m.y, 0.0, 1.0)) - 0.12) / 0.7854, 0.004, 0.99));
            vec3 c = texture2D(uSky, uv).rgb;
            c = c * c * 4.0 * vec3(1.25, 1.06, 0.95);
            // The photograph stops at 45 degrees. Plain dusk blue above that.
            c = mix(c, vec3(0.75, 1.05, 1.55), smoothstep(0.4, 0.62, m.y));
            float s = max(dot(normalize(m), uSun), 0.0);
            c += vec3(1.0, 0.62, 0.32) * (pow(s, 90.0) * 2.2 + pow(s, 1800.0) * 16.0);
            gl_FragColor = vec4(min(c * mix(1.0, 0.5, water), vec3(7.0)), 1.0);
          }`,
      }),
    [assets],
  );

  useFrame(({ gl, camera }) => {
    const c = mirror.camera;
    mirror.time.value = film.rain;
    // Nobody can see the hall from inside the vault.
    gl.shadowMap.autoUpdate = film.v <= DIVE;
    if (film.v > DIVE || !opening.real) return;
    if (!floor.current || !(camera instanceof PerspectiveCamera)) return;
    camera.updateMatrixWorld();
    c.position.set(camera.position.x, -camera.position.y, camera.position.z);
    camera.getWorldDirection(aim);
    aim.y *= -1;
    up.set(0, 1, 0).applyQuaternion(camera.quaternion);
    up.y *= -1;
    c.up.copy(up).negate();
    c.lookAt(aim.add(c.position));
    c.projectionMatrix.copy(camera.projectionMatrix);
    c.updateMatrixWorld();
    // Image space to texture space, then camera, for points on the floor.
    mirror.matrix.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(c.projectionMatrix).multiply(c.matrixWorldInverse);
    const shadows = gl.shadowMap.autoUpdate;
    gl.shadowMap.autoUpdate = false;
    floor.current.visible = false;
    gl.setRenderTarget(mirror.target);
    gl.clear();
    gl.render(scene, c);
    gl.setRenderTarget(null);
    floor.current.visible = true;
    gl.shadowMap.autoUpdate = shadows;
  }, -5);

  return (
    <>
      <mesh geometry={walls} material={wallMaterial} castShadow receiveShadow />
      <mesh ref={floor} geometry={ground} material={floorMaterial} receiveShadow />
      <mesh material={sky} position={[0, 60, -170]} frustumCulled={false}>
        <planeGeometry args={[700, 400]} />
      </mesh>
      <directionalLight
        ref={sun}
        position={[SUN[0] * 70, 6 + SUN[1] * 70, -19 + SUN[2] * 70]}
        color={[SUN_LIGHT[0] / 19, SUN_LIGHT[1] / 19, SUN_LIGHT[2] / 19]}
        intensity={19}
        castShadow
        shadow-mapSize={[shadow, shadow]}
        shadow-bias={-0.0009}
        shadow-normalBias={0.06}
        shadow-radius={1.5}
      >
        <orthographicCamera attach="shadow-camera" args={[-9, 9, 17, -17, 5, 120]} />
      </directionalLight>
      <SunTarget light={sun} />
      <Dust />
      {/* Seen only by the sun: keeps it from creeping under the far wall. */}
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * (SLOT.half + 5), 8, HALL.far - 1.2]} material={unseen} castShadow>
          <boxGeometry args={[10, 24, 2]} />
        </mesh>
      ))}
    </>
  );
}

function SunTarget({ light }: { light: React.RefObject<DirectionalLight | null> }) {
  const scene = useThree((s) => s.scene);
  useEffect(() => {
    const t = light.current?.target;
    if (!t) return;
    t.position.set(0, 6, -19);
    scene.add(t);
    return () => void scene.remove(t);
  }, [light, scene]);
  return null;
}

/** Motes, visible only where they drift through the sun. */
function Dust() {
  const [g, m] = useMemo(() => {
    const n = 2600;
    const p = new Float32Array(n * 3);
    const k = new Float32Array(n);
    let s = 3;
    const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < n; i++) {
      const z = -44 + r() * 49;
      p.set([((z + 44) * SUN[0]) / SUN[2] + (r() - 0.5) * 1.5, r() * 7, z], i * 3);
      k[i] = r();
    }
    const geo = new BufferGeometry();
    geo.setAttribute("position", new BufferAttribute(p, 3));
    geo.setAttribute("seed", new BufferAttribute(k, 1));
    const material = new ShaderMaterial({
      transparent: true, depthWrite: false, blending: 2,
      uniforms: { uTime: { value: 0 }, uSun: { value: sunDirection }, uScale: { value: 900 } },
      vertexShader: /* glsl */ `
        attribute float seed;
        uniform float uTime, uScale;
        uniform vec3 uSun;
        varying float vLit;
        void main() {
          vec3 p = position;
          float t = uTime * 0.11 + seed * 60.0;
          p += vec3(sin(t * 1.3 + seed * 9.0) * 0.22, sin(t + seed * 20.0) * 0.3, cos(t * 0.8) * 0.35);
          vec3 q = p + uSun * ((${HALL.far.toFixed(1)} - p.z) / uSun.z);
          vLit = smoothstep(${SLOT.half.toFixed(2)}, ${(SLOT.half - 0.08).toFixed(2)}, abs(q.x)) * (0.3 + 0.7 * fract(seed * 17.0));
          vec4 v = viewMatrix * vec4(p, 1.0);
          vLit *= smoothstep(0.3, 1.2, -v.z) * smoothstep(26.0, 8.0, -v.z);
          gl_PointSize = clamp(uScale * (0.0032 + seed * 0.003) / -v.z, 1.0, 7.0);
          gl_Position = projectionMatrix * v;
        }`,
      fragmentShader: /* glsl */ `
        varying float vLit;
        void main() {
          float r = length(gl_PointCoord - 0.5);
          gl_FragColor = vec4(vec3(1.0, 0.72, 0.45) * 2.4 * vLit * smoothstep(0.5, 0.1, r), 1.0);
        }`,
    });
    return [geo, material];
  }, []);
  useFrame(({ clock, size, viewport }) => {
    m.uniforms.uTime.value = clock.elapsedTime;
    m.uniforms.uScale.value = size.height * viewport.dpr * 1.4;
  });
  return <points geometry={g} material={m} frustumCulled={false} layers={NO_MIRROR} />;
}
