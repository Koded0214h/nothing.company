"use client";
import { useFrame, useThree } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import {
  AdditiveBlending, BoxGeometry, BufferAttribute, BufferGeometry, Color, CubeCamera, Group, HalfFloatType, MeshStandardMaterial, PMREMGenerator, ShaderMaterial,
  WebGLCubeRenderTarget, type Material, type Texture, type WebGLRenderTarget, type WebGLRenderer,
} from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { Assets } from "./assets";
import { MACHINE } from "./room.ts";
import { TURN_TO_FINISH, emptied, extracted, film, handsOn, nothing, opening, useFilm } from "./state";
import { smooth } from "./path";
import { stone } from "./Wonders";

export const RING = 1.45;

const bar = (w: number, h: number, d: number, x: number, y: number, z: number, r = 0.012) =>
  new RoundedBoxGeometry(w, h, d, 3, r).translate(x, y, z);

function merge(list: BufferGeometry[]) {
  return mergeGeometries(
    list.map((g) => {
      const p = g.index ? g.toNonIndexed() : g;
      for (const k of Object.keys(p.attributes)) if (k !== "position" && k !== "normal") p.deleteAttribute(k);
      return p;
    }),
  )!;
}

/** Steel with the fine, uneven smear of a real machined surface. */
function steel(color: string, rough: number, scan: Texture, wear = 0.25) {
  const m = new MeshStandardMaterial({ color: new Color(color), metalness: 1, roughness: rough });
  m.onBeforeCompile = (s) => {
    s.uniforms.uScan = { value: scan };
    s.uniforms.uWear = { value: wear };
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vOwn;").replace("#include <project_vertex>", "#include <project_vertex>\nvOwn = position;");
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vOwn;\nuniform sampler2D uScan;\nuniform float uWear;")
      .replace(
        "#include <roughnessmap_fragment>",
        /* glsl */ `
        float r0 = length(vOwn.xy);
        float smear = texture2D(uScan, vec2(r0 * 5.0, atan(vOwn.y, vOwn.x) * 0.35)).r;
        float marks = texture2D(uScan, vOwn.xy * 0.9 + vOwn.z * 0.7).r;
        float roughnessFactor = clamp(roughness + (smear - 0.6) * uWear * 0.55 + (marks - 0.6) * uWear * 0.5, 0.08, 1.0);`,
      );
  };
  m.customProgramCacheKey = () => "film-steel";
  return m;
}

const blankCube = () => new WebGLCubeRenderTarget(256, { type: HalfFloatType, generateMipmaps: true });
export type Reflections = { env: WebGLRenderTarget; maker: PMREMGenerator; materials: Material[] };
/**
 * Reflections start out black and are filled in on the third frame. Materials have them from the beginning, because
 * adding them later compiles every shader again. Nothing is drawn here: the maker's own shaders are only collected,
 * so that they can be compiled in the background with the rest.
 */
export function blankReflections(gl: WebGLRenderer): Reflections {
  const maker = new PMREMGenerator(gl);
  const inside = maker as unknown as { _renderCube?: (target: unknown, level: number, m: Material) => void };
  const materials = new Set<Material>();
  inside._renderCube = (_, __, m) => void materials.add(m);
  const cube = blankCube();
  const env = maker.fromCubemap(cube.texture);
  delete inside._renderCube;
  cube.dispose();
  gl.initRenderTarget(env);
  return { env, maker, materials: [...materials] };
}

export function Machine({ assets, hide, reflections }: { assets: Assets; hide: React.RefObject<Group | null>; reflections: Reflections }) {
  const { env, maker } = reflections;
  const root = useRef<Group>(null);
  const ring = useRef<Group>(null);
  const middle = useRef<Group>(null);
  const inner = useRef<Group>(null);
  const halo = useRef<Group>(null);
  const cube = useRef<Group>(null);
  const captured = useRef(0);
  const { gl, scene } = useThree();

  const m = useMemo(
    () => ({
      steel: steel("#b9b4ac", 0.27, assets.metal, 0.35),
      dark: steel("#3b3a3a", 0.42, assets.metal, 0.3),
      bronze: steel("#b07c48", 0.28, assets.metal, 0.3),
    }),
    [assets],
  );
  for (const x of Object.values(m)) {
    x.envMap = env.texture;
    x.envMapIntensity = 1.25;
  }
  const rock = useMemo(() => stone(assets, 0.4, 0.8), [assets]);

  useFrame(({ clock }, rawDt) => {
    const dt = Math.min(rawDt, 0.05);
    const t = clock.elapsedTime;
    const live = handsOn();
    if (live && film.holding && extracted() < 1) film.spin += dt * 2.6;
    film.spin *= Math.exp(-dt * (film.holding ? 0.9 : 1.6));
    if (!live && Math.abs(film.spin) < 0.01) film.spin = 0;
    film.turn = Math.min(TURN_TO_FINISH, Math.max(0, film.turn + film.spin * dt));
    if (film.turn <= 0 || film.turn >= TURN_TO_FINISH) film.spin *= Math.exp(-dt * 12);
    const e = emptied();
    const turn = e * TURN_TO_FINISH;
    if (ring.current) ring.current.rotation.z = -turn;
    // The inner rings never quite rest, and tumble once the ring is turned.
    middle.current?.rotation.set(0.3 + Math.sin(t * 0.21) * 0.1 + turn * 0.5, 0.2 + Math.sin(t * 0.16) * 0.12, turn * 1.1 + t * 0.06);
    inner.current?.rotation.set(-0.5 - turn * 0.9 + Math.sin(t * 0.26) * 0.08, 0.5 + turn * 0.35 - t * 0.05, -turn * 1.5);

    // What is left over: first the size of a fist, then most of the cube, then loose in the hall.
    const free = smooth(0.87, 1, film.p) * smooth(0.95, 1, e);
    nothing.radius = smooth(0.4, 1, e) * 0.4 + free * 6.6;
    nothing.at.set(MACHINE[0], MACHINE[1] + free * 5.0, MACHINE[2] - free * 1.2);
    if (halo.current) {
      halo.current.position.set(0, 1.55 + free * 3.45 + Math.sin(t * 0.3) * 0.04, -1.9 + free * 0.7);
      halo.current.scale.setScalar(1 + free * 1.5);
      halo.current.rotation.z = -t * 0.018 - turn * 0.12;
    }
    if (cube.current) {
      cube.current.position.y = Math.sin(t * 0.6) * 0.018;
      cube.current.rotation.y = Math.sin(t * 0.23) * 0.05;
    }

    const d = extracted();
    const stage = d >= 0.995 ? 3 : d > 0.66 ? 2 : d > 0.33 ? 1 : 0;
    const ui = useFilm.getState();
    if (ui.stage !== stage || ui.hands !== live) useFilm.setState({ stage, hands: live });
  }, -15);

  // One look around from inside the cube gives the steel its real surroundings.
  useFrame(() => {
    if (!opening.real || captured.current++ !== 3 || !root.current) return;
    const target = blankCube();
    const eye = new CubeCamera(0.05, 400, target);
    eye.position.set(MACHINE[0], MACHINE[1], MACHINE[2] + 0.9);
    const seen = [root.current, hide.current].filter((o) => o !== null);
    const before = seen.map((o) => o.visible);
    seen.forEach((o) => (o.visible = false));
    eye.update(gl, scene);
    seen.forEach((o, i) => (o.visible = before[i]));
    // Writes into the texture the materials already hold. (The types wrongly ask for a cube here.)
    maker.fromCubemap(target.texture, env as WebGLCubeRenderTarget);
    maker.dispose();
    target.dispose();
  }, -8);

  const g = assets.machine;
  return (
    <group ref={root} position={MACHINE}>
      <mesh geometry={g.claws} material={rock} castShadow receiveShadow />
      <group ref={halo}>
        <mesh geometry={g.halo} material={rock} castShadow receiveShadow />
      </group>
      <group ref={ring}>
        <mesh geometry={g.ring} material={m.steel} castShadow receiveShadow />
        <mesh geometry={g.teeth} material={m.dark} castShadow receiveShadow />
      </group>
      <group ref={middle}>
        <mesh geometry={g.middle} material={m.bronze} castShadow receiveShadow />
      </group>
      <group ref={inner}>
        <mesh geometry={g.inner} material={m.bronze} castShadow receiveShadow />
      </group>
      <group ref={cube}>
        <Cube env={m.steel} />
      </group>
    </group>
  );
}

/** Glass, what is in it, and what is left of that. */
function Cube({ env }: { env: MeshStandardMaterial }) {
  const glass = useMemo(() => new BoxGeometry(1, 1, 1), []);
  const frame = useMemo(() => {
    const list: BufferGeometry[] = [];
    const e = 0.5;
    for (const a of [-e, e]) for (const b of [-e, e]) list.push(bar(1.024, 0.024, 0.024, 0, a, b, 0.005), bar(0.024, 1.024, 0.024, a, 0, b, 0.005), bar(0.024, 0.024, 1.024, a, b, 0, 0.005));
    return merge(list);
  }, []);
  const pane = useMemo(
    () =>
      new ShaderMaterial({
        transparent: true, depthWrite: false, blending: AdditiveBlending,
        uniforms: { uTime: { value: 0 } },
        vertexShader: "varying vec3 vN, vV, vP; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vP = position; vN = mat3(modelMatrix) * normal; vV = cameraPosition - w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }",
        fragmentShader: /* glsl */ `
          varying vec3 vN, vV, vP;
          void main() {
            vec3 v = normalize(vV), n = normalize(vN);
            float f = 0.04 + 0.96 * pow(1.0 - abs(dot(n, v)), 5.0);
            vec3 r = reflect(-v, n);
            // The slot and the roof opening, as they would appear in the pane.
            vec3 c = vec3(1.0, 0.74, 0.5) * smoothstep(0.1, 0.02, abs(r.x)) * step(r.z, 0.0) * 5.0;
            c += vec3(0.6, 0.75, 1.0) * smoothstep(0.75, 0.95, r.y) * 1.6 + vec3(0.1, 0.09, 0.085);
            gl_FragColor = vec4(c * f, 1.0);
          }`,
      }),
    [],
  );
  const [motes, dust] = useMemo(() => {
    const n = 1500;
    const p = new Float32Array(n * 3);
    for (let i = 0; i < n * 3; i++) p[i] = (Math.random() - 0.5) * 0.94;
    const geo = new BufferGeometry();
    geo.setAttribute("position", new BufferAttribute(p, 3));
    const mat = new ShaderMaterial({
      transparent: true, depthWrite: false, blending: AdditiveBlending,
      uniforms: { uTime: { value: 0 }, uGone: { value: 0 }, uLight: { value: 1 }, uScale: { value: 900 } },
      vertexShader: /* glsl */ `
        uniform float uTime, uGone, uScale, uLight;
        varying float vA;
        float h(vec3 p) { return fract(sin(dot(p, vec3(12.98, 78.2, 37.7))) * 43758.5); }
        void main() {
          float s = h(position);
          vec3 p = position + 0.03 * vec3(sin(uTime * 0.5 + s * 40.0), sin(uTime * 0.37 + s * 70.0), cos(uTime * 0.43 + s * 50.0));
          // Each mote leaves at its own moment, spiralling out through the back plate.
          float go = smoothstep(s * 0.75, s * 0.75 + 0.25, uGone);
          float a = go * 5.0;
          p.xy = mat2(cos(a), -sin(a), sin(a), cos(a)) * p.xy * (1.0 - go);
          p.z = mix(p.z, -0.5, go * go);
          vA = (1.0 - smoothstep(0.85, 1.0, go)) * (0.35 + 0.65 * h(position.zxy)) * uLight;
          vec4 v = viewMatrix * modelMatrix * vec4(p, 1.0);
          gl_PointSize = clamp(uScale * (0.0022 + s * 0.0035) / -v.z, 1.0, 9.0);
          gl_Position = projectionMatrix * v;
        }`,
      fragmentShader: "varying float vA; void main() { float r = length(gl_PointCoord - 0.5); gl_FragColor = vec4(vec3(1.0, 0.82, 0.6) * vA * smoothstep(0.5, 0.0, r) * 1.6, 1.0); }",
    });
    return [geo, mat];
  }, []);
  const glow = useMemo(
    () =>
      new ShaderMaterial({
        transparent: true, depthWrite: false, blending: AdditiveBlending,
        uniforms: { uOn: { value: 1 } },
        vertexShader: "varying vec2 vUv; void main() { vUv = uv - 0.5; vec4 c = viewMatrix * modelMatrix * vec4(0.0, 0.0, 0.0, 1.0); c.xy += position.xy; gl_Position = projectionMatrix * c; }",
        fragmentShader: "varying vec2 vUv; uniform float uOn; void main() { float r = length(vUv) * 2.0; float f = pow(max(0.0, 1.0 - r), 3.0); gl_FragColor = vec4(vec3(1.0, 0.8, 0.58) * (f * 0.32 + pow(f, 5.0) * 1.8) * uOn, 1.0); }",
      }),
    [],
  );
  useFrame(({ clock, size, viewport }) => {
    const e = emptied();
    const light = 1 - smooth(0.36, 0.66, e);
    dust.uniforms.uTime.value = clock.elapsedTime;
    dust.uniforms.uGone.value = smooth(0, 1, e / 0.36);
    dust.uniforms.uLight.value = light;
    dust.uniforms.uScale.value = size.height * viewport.dpr * 1.5;
    glow.uniforms.uOn.value = light;
  });
  return (
    <>
      <mesh geometry={frame} material={env} castShadow receiveShadow />
      <points geometry={motes} material={dust} renderOrder={2} />
      <mesh material={glow} renderOrder={3}>
        <planeGeometry args={[0.96, 0.96]} />
      </mesh>
      <mesh geometry={glass} material={pane} renderOrder={6} scale={0.998} />
    </>
  );
}
