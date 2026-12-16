"use client";
import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import {
  AdditiveBlending, BackSide, BoxGeometry, BufferAttribute, BufferGeometry, Color, CubeCamera, CylinderGeometry, ExtrudeGeometry, Group, HalfFloatType,
  InstancedMesh, LatheGeometry, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, PMREMGenerator, Path, ShaderMaterial, Shape, Vector2,
  Vector3, WebGLCubeRenderTarget, type Texture,
} from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { Assets } from "./assets";
import { MACHINE } from "./room.ts";
import { TURN_TO_FINISH, extracted, film, handsOn, useFilm } from "./state";
import { smooth } from "./path";

export const RING = 1.42;

const bar = (w: number, h: number, d: number, x: number, y: number, z: number, r = 0.012) =>
  new RoundedBoxGeometry(w, h, d, 3, r).translate(x, y, z);

/** A machined ring: chamfered, stepped and grooved. */
function ringGeometry() {
  const a = 1.27;
  const b = 1.53;
  const t = 0.085;
  const c = 0.012;
  const g = 0.008;
  const profile: [number, number][] = [
    [a + c, -t], [1.33, -t], [1.335, -t + g], [1.35, -t + g], [1.355, -t], [1.46, -t], [1.465, -t + g], [1.475, -t + g], [1.48, -t], [b - c, -t], [b, -t + c],
    [b, -0.03], [b - 0.018, -0.022], [b - 0.018, 0.022], [b, 0.03],
    [b, t - c], [b - c, t], [1.48, t], [1.475, t - g], [1.465, t - g], [1.46, t], [1.355, t], [1.35, t - g], [1.335, t - g], [1.33, t], [a + c, t], [a, t - c], [a, -t + c], [a + c, -t],
  ];
  // Repeated points keep the edges crisp.
  const points = profile.flatMap(([x, y]) => [new Vector2(x, y)]);
  const lathe = new LatheGeometry(points, 220).toNonIndexed();
  lathe.computeVertexNormals();
  return smoothAround(lathe).rotateX(Math.PI / 2);
}

/** Facets around the ring get round normals again, while the profile stays sharp. */
function smoothAround(g: BufferGeometry) {
  const p = g.attributes.position;
  const n = g.attributes.normal;
  const v = new Vector3();
  const f = new Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    f.fromBufferAttribute(n, i);
    const mid = new Vector3();
    const t = i - (i % 3);
    for (let k = 0; k < 3; k++) mid.add(new Vector3().fromBufferAttribute(p, t + k));
    const out = Math.sign(f.x * mid.x + f.z * mid.z) * Math.hypot(f.x, f.z);
    const l = Math.hypot(v.x, v.z);
    n.setXYZ(i, (v.x / l) * out, f.y, (v.z / l) * out);
  }
  return g;
}

function cradle() {
  const list: BufferGeometry[] = [];
  // Rear pylon and the arm that holds the cube.
  list.push(bar(0.3, 2.0, 0.36, 0, -0.65, -1.62, 0.02), bar(0.16, 0.16, 0.95, 0, 0, -1.02, 0.02), bar(0.42, 0.42, 0.05, 0, 0, -0.56, 0.015));
  // Base and the two roller housings the ring rests in.
  list.push(bar(2.3, 0.13, 0.62, 0, -1.585, 0, 0.02));
  for (const s of [-1, 1]) {
    list.push(bar(0.4, 0.34, 0.1, s * 0.82, -1.38, 0.2, 0.02), bar(0.4, 0.34, 0.1, s * 0.82, -1.38, -0.2, 0.02));
    for (const z of [-0.265, 0.265]) for (const [x, y] of [[-0.13, -0.1], [0.13, -0.1], [-0.13, 0.1], [0.13, 0.1]])
      list.push(new CylinderGeometry(0.016, 0.016, 0.02, 6).rotateX(Math.PI / 2).translate(s * 0.82 + x, -1.38 + y, z));
  }
  return merge(list);
}
function rollers() {
  return merge([-1, 1].flatMap((s) => {
    const a = new Vector3(s * 0.82, -1.39, 0);
    return [new CylinderGeometry(0.085, 0.085, 0.26, 40).rotateX(Math.PI / 2).translate(a.x, a.y, a.z), new CylinderGeometry(0.03, 0.03, 0.56, 24).rotateX(Math.PI / 2).translate(a.x, a.y, a.z)];
  }));
}
/** Twelve blades reaching in towards the cube, like an iris. */
function blades() {
  const s = new Shape();
  s.moveTo(-0.075, 0).lineTo(0.075, 0).lineTo(0.03, -0.34).lineTo(-0.012, -0.34).closePath();
  const hole = new Path();
  hole.moveTo(-0.035, -0.05).lineTo(0.035, -0.05).lineTo(0.014, -0.2).lineTo(-0.012, -0.2).closePath();
  s.holes.push(hole);
  const one = new ExtrudeGeometry(s, { depth: 0.03, bevelEnabled: true, bevelSize: 0.004, bevelThickness: 0.004, bevelSegments: 2 }).translate(0, 1.275, -0.015);
  return merge(Array.from({ length: 12 }, (_, i) => one.clone().rotateZ((i / 12) * Math.PI * 2)));
}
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

export function Machine({ assets, hide, onCaptured }: { assets: Assets; hide: React.RefObject<Group | null>; onCaptured: (env: Texture) => void }) {
  const root = useRef<Group>(null);
  const ring = useRef<Group>(null);
  const inner = useRef<Group>(null);
  const ticks = useRef<InstancedMesh>(null);
  const bolts = useRef<InstancedMesh>(null);
  const voidBox = useRef<Mesh>(null);
  const captured = useRef(0);
  const { gl, scene } = useThree();

  const g = useMemo(() => ({ ring: ringGeometry(), cradle: cradle(), rollers: rollers(), blades: blades() }), []);
  const m = useMemo(
    () => ({
      steel: steel("#c9c5be", 0.26, assets.metal, 0.35),
      dark: steel("#3b3a3a", 0.42, assets.metal, 0.3),
      bronze: steel("#a8794c", 0.3, assets.metal, 0.3),
    }),
    [assets],
  );

  useEffect(() => {
    const x = new Matrix4();
    const n = 120;
    for (let i = 0; i < n; i++) {
      const long = i % 10 === 0;
      const a = (i / n) * Math.PI * 2;
      x.makeRotationZ(a).multiply(new Matrix4().makeTranslation(0, 1.432 - (long ? 0.012 : 0), 0.0855)).scale(new Vector3(1, long ? 2 : 1, 1));
      ticks.current?.setMatrixAt(i, x);
    }
    for (let i = 0; i < 24; i++) {
      x.makeRotationZ(((i + 0.5) / 24) * Math.PI * 2).multiply(new Matrix4().makeTranslation(0, 1.302, 0.088)).multiply(new Matrix4().makeRotationX(Math.PI / 2));
      bolts.current?.setMatrixAt(i, x);
    }
    if (ticks.current) ticks.current.instanceMatrix.needsUpdate = true;
    if (bolts.current) bolts.current.instanceMatrix.needsUpdate = true;
  }, []);

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.05);
    const e = extracted();
    const live = handsOn();
    if (live && film.holding && e < 1) film.spin += dt * 2.6;
    film.spin *= Math.exp(-dt * (film.holding ? 0.9 : 1.6));
    if (!live && Math.abs(film.spin) < 0.01) film.spin = 0;
    film.turn = Math.min(TURN_TO_FINISH, Math.max(0, film.turn + film.spin * dt));
    if (film.turn <= 0 || film.turn >= TURN_TO_FINISH) film.spin *= Math.exp(-dt * 12);
    if (ring.current) ring.current.rotation.z = -film.turn;
    if (inner.current) inner.current.rotation.z = film.turn * 1.6;
    if (voidBox.current) (voidBox.current.material as MeshBasicMaterial).opacity = smooth(0.36, 0.8, e);

    const stage = e >= 0.995 ? 3 : e > 0.66 ? 2 : e > 0.33 ? 1 : 0;
    const ui = useFilm.getState();
    if (ui.stage !== stage || ui.hands !== live) useFilm.setState({ stage, hands: live });
  });

  // One look around from inside the cube gives the steel its real surroundings.
  useFrame(() => {
    if (captured.current++ !== 3 || !root.current) return;
    const target = new WebGLCubeRenderTarget(256, { type: HalfFloatType, generateMipmaps: true });
    const eye = new CubeCamera(0.05, 400, target);
    eye.position.set(MACHINE[0], MACHINE[1], MACHINE[2] + 0.9);
    const seen = [root.current, hide.current].filter((o) => o !== null);
    const before = seen.map((o) => o.visible);
    seen.forEach((o) => (o.visible = false));
    eye.update(gl, scene);
    seen.forEach((o, i) => (o.visible = before[i]));
    const maker = new PMREMGenerator(gl);
    const env = maker.fromCubemap(target.texture).texture;
    for (const x of Object.values(m)) {
      x.envMap = env;
      x.envMapIntensity = 1.25;
      x.needsUpdate = true;
    }
    maker.dispose();
    target.dispose();
    onCaptured(env);
  }, -8);

  return (
    <group ref={root} position={MACHINE}>
      <mesh geometry={g.cradle} material={m.dark} castShadow receiveShadow />
      <mesh geometry={g.rollers} material={m.steel} castShadow receiveShadow />
      <group ref={ring}>
        <mesh geometry={g.ring} material={m.steel} castShadow receiveShadow />
        <mesh geometry={g.blades} material={m.dark} castShadow receiveShadow />
        <instancedMesh ref={ticks} args={[undefined, undefined, 120]} material={m.dark} frustumCulled={false}>
          <boxGeometry args={[0.0035, 0.02, 0.002]} />
        </instancedMesh>
        <instancedMesh ref={bolts} args={[undefined, undefined, 24]} material={m.dark} frustumCulled={false}>
          <cylinderGeometry args={[0.011, 0.011, 0.012, 6]} />
        </instancedMesh>
      </group>
      <group ref={inner} position-z={-0.16}>
        <mesh material={m.bronze} castShadow>
          <torusGeometry args={[1.12, 0.018, 20, 200]} />
        </mesh>
        {[0, 1, 2].map((i) => (
          <group key={i} rotation-z={(i / 3) * Math.PI * 2}>
            <mesh material={m.bronze} position-y={1.12} castShadow>
              <boxGeometry args={[0.12, 0.055, 0.06]} />
            </mesh>
          </group>
        ))}
      </group>
      <Cube env={m.steel} />
      <mesh ref={voidBox} renderOrder={4}>
        <boxGeometry args={[0.965, 0.965, 0.965]} />
        <meshBasicMaterial color="#000000" transparent opacity={0} side={BackSide} depthWrite={false} toneMapped={false} />
      </mesh>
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
    const e = extracted();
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
