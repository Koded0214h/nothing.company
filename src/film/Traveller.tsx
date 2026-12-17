"use client";
import { useFrame } from "@react-three/fiber";
import { useMemo, useRef, type RefObject } from "react";
import {
  AdditiveBlending, CatmullRomCurve3, Color, DoubleSide, Group, MeshBasicMaterial, MeshStandardMaterial, PointLight, ShaderMaterial, TubeGeometry, Vector3, type Texture,
} from "three";
import type { Assets } from "./assets";
import { emptied, film, useFilm } from "./state";
import { smooth, walker } from "./path";

/** Sunlight grazing an edge is far brighter than the frame and thinner than a pixel, which breaks into dashes. */
const SOFT_RIM = "outgoingLight = min(outgoingLight, vec3(0.12, 0.07, 0.045));\n#include <opaque_fragment>";
const OPEN = "#include <aomap_fragment>\nreflectedLight.indirectDiffuse *= vOpen;\nreflectedLight.indirectSpecular *= vOpen;\nreflectedLight.directDiffuse *= mix(0.5, 1.0, vOpen);";

/** Where the sculpted right hand closes, from tools/blender/traveller.py. */
const HAND = new Vector3(0.352, 0.987, -0.359);
const LAMP = new Vector3(0.63, 1.74, -0.4);

const plain = (color: string, roughness: number) => {
  const m = new MeshStandardMaterial({ color, roughness });
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nattribute float open;\nvarying float vOpen;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvOpen = open;");
    s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nvarying float vOpen;").replace("#include <aomap_fragment>", OPEN).replace("#include <opaque_fragment>", SOFT_RIM);
  };
  m.customProgramCacheKey = () => "film-plain";
  return m;
};

type Moves = { uSway: { value: Vector3 }; uTime: { value: number }; uPace: { value: number } };
/** Heavy wool. Blender gave it its folds; this makes them swing. */
const wool = (color: string, moves: Moves, top: number, length: number) => {
  const m = new MeshStandardMaterial({ color: new Color(color), roughness: 0.96, side: DoubleSide });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, moves, { uTop: { value: top }, uLength: { value: length } });
    s.vertexShader = s.vertexShader
      .replace("#include <common>", "#include <common>\nattribute float open;\nuniform vec3 uSway;\nuniform float uTime, uPace, uTop, uLength;\nvarying vec3 vOwn;\nvarying float vOpen;")
      .replace(
        "#include <begin_vertex>",
        /* glsl */ `#include <begin_vertex>
        // Nothing moves at the shoulders, everything moves at the hem, and the hem is always late.
        float hang = pow(clamp((uTop - position.y) / uLength, 0.0, 1.0), 1.5);
        float round_ = atan(position.z, position.x);
        float wave = sin(round_ * 3.0 + position.y * 4.0 + uTime * 1.1) * 0.5 + sin(round_ * 5.0 - position.y * 7.0 - uTime * 1.7) * 0.3;
        transformed.z += hang * (uSway.x * sign(position.x) * smoothstep(0.0, 0.2, abs(position.x)) + uSway.y);
        transformed.x += hang * uSway.z;
        transformed.xz += normal.xz * hang * wave * (0.012 + uPace * 0.026);
        vOwn = position;
        vOpen = open;`,
      );
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vOwn;\nvarying float vOpen;\nfloat grain(vec3 p) { return fract(sin(dot(floor(p), vec3(12.9, 78.2, 37.7))) * 43758.5); }")
      .replace(
        "#include <color_fragment>",
        /* glsl */ `#include <color_fragment>
        diffuseColor.rgb *= 0.84 + 0.32 * grain(vOwn * 380.0);
        // Road dust on the hem.
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.11, 0.085, 0.06), smoothstep(0.62, 0.2, vOwn.y + grain(vOwn * 30.0) * 0.06) * 0.55);`,
      )
      .replace("#include <aomap_fragment>", OPEN)
      .replace("#include <opaque_fragment>", `float nap = pow(1.0 - abs(dot(normalize(vViewPosition), normal)), 3.0);\noutgoingLight += nap * irradianceNap;\n${SOFT_RIM}`)
      .replace("#include <lights_fragment_end>", "#include <lights_fragment_end>\nvec3 irradianceNap = reflectedLight.indirectDiffuse * 2.2;");
  };
  m.customProgramCacheKey = () => "film-wool";
  return m;
};

/** A bent branch, with a crook at the top for the lantern. */
function staff() {
  const points = [[0.33, 0.0, -0.36], [0.338, 0.5, -0.352], [HAND.x, HAND.y, HAND.z], [0.372, 1.4, -0.37], [0.392, 1.78, -0.385], [0.43, 1.95, -0.395], [0.51, 2.01, -0.4], [0.59, 1.96, -0.4], [0.622, 1.86, -0.4], [0.605, 1.8, -0.4]];
  const g = new TubeGeometry(new CatmullRomCurve3(points.map((p) => new Vector3(...p))), 90, 0.0165, 9);
  const p = g.attributes.position;
  const n = g.attributes.normal;
  for (let i = 0; i < p.count; i++) {
    const row = Math.floor(i / 10) / 90;
    const thin = -0.006 * smooth(0.55, 1, row) + 0.0022 * Math.sin(row * 60) + 0.0015 * Math.sin(row * 140 + (i % 10));
    p.setXYZ(i, p.getX(i) + n.getX(i) * thin, p.getY(i) + n.getY(i) * thin, p.getZ(i) + n.getZ(i) * thin);
  }
  return g;
}

/** The traveller. Their stride comes from distance covered, so it always matches the scroll. */
export function Traveller({ assets, env, body: seen }: { assets: Assets; env: Texture; body: RefObject<Group | null> }) {
  // The lantern's light stays on when the body is hidden. Losing a light would recompile every shader.
  const root = useRef<Group>(null);
  const body = useRef<Group>(null);
  const hips = useRef<(Group | null)[]>([]);
  const knees = useRef<(Group | null)[]>([]);
  const lamp = useRef<Group>(null);
  const light = useRef<PointLight>(null);
  const q = useRef({ z: NaN, phase: 0, pace: 0, swing: 0, speed: 0 });
  const at = useMemo(() => new Vector3(), []);
  const moves = useMemo<Moves>(() => ({ uSway: { value: new Vector3() }, uTime: { value: 0 }, uPace: { value: 0 } }), []);
  const branch = useMemo(staff, []);
  const m = useMemo(
    () => ({
      cloak: wool("#2a1f1b", moves, 1.32, 1.1),
      mantle: wool("#33261f", moves, 1.38, 1.6),
      dark: plain("#141214", 0.92),
      wood: new MeshStandardMaterial({ color: "#3a2818", roughness: 0.82 }),
      iron: new MeshStandardMaterial({ color: "#2a2725", roughness: 0.5, metalness: 1 }),
    }),
    [moves],
  );
  const flame = useMemo(() => new MeshBasicMaterial({ color: "#ffb765" }), []);
  const halo = useMemo(
    () =>
      new ShaderMaterial({
        transparent: true, depthWrite: false, blending: AdditiveBlending,
        uniforms: { uOn: { value: 1 } },
        vertexShader: "varying vec2 vUv; void main() { vUv = uv - 0.5; vec4 c = viewMatrix * modelMatrix * vec4(0.0, 0.0, 0.0, 1.0); c.xy += position.xy; gl_Position = projectionMatrix * c; }",
        fragmentShader: "varying vec2 vUv; uniform float uOn; void main() { float f = pow(max(0.0, 1.0 - length(vUv) * 2.0), 2.6); gl_FragColor = vec4(vec3(1.0, 0.56, 0.22) * (f * 0.34 + pow(f, 6.0) * 1.6) * uOn, 1.0); }",
      }),
    [],
  );
  for (const x of Object.values(m)) {
    x.envMap = env;
    x.envMapIntensity = 0.9;
  }

  useFrame(({ camera, clock }, rawDt) => {
    if (!root.current || !body.current || !seen.current) return;
    const dt = Math.max(1e-3, Math.min(rawDt, 0.05));
    walker(film.p, at);
    const s = q.current;
    const moved = Number.isNaN(s.z) ? 0 : s.z - at.z;
    s.z = at.z;
    const speed = Math.min(2.6, Math.abs(moved) / dt);
    s.pace += (smooth(0.05, 1.1, speed) - s.pace) * (1 - Math.exp(-7 * dt));
    // Very fast scrolling glides, because legs at that speed would look absurd.
    s.phase += Math.sign(moved) * Math.min(Math.abs(moved), 2.6 * dt) * 4.15;
    const { phase, pace } = s;
    const swing = Math.sin(phase);
    hips.current.forEach((g, i) => {
      if (g) g.rotation.x = (i ? -1 : 1) * swing * 0.42 * pace;
    });
    knees.current.forEach((g, i) => {
      if (g) g.rotation.x = -Math.max(0, Math.cos(phase + (i ? Math.PI : 0))) * 0.75 * pace;
    });
    const t = clock.elapsedTime;
    moves.uTime.value = t;
    moves.uPace.value = pace;
    moves.uSway.value.set(swing * 0.07 * pace, 0.075 * pace * Math.sign(moved || 1), Math.cos(phase) * 0.022 * pace);
    body.current.position.y = Math.abs(Math.cos(phase)) * 0.028 * pace - 0.014 * pace;
    body.current.rotation.set(-0.03 * pace, swing * 0.03 * pace, Math.cos(phase) * 0.014 * pace + Math.sin(t * 0.5) * 0.003);
    // The lantern swings on its own clock, pushed by the stride.
    s.speed += (-s.swing * 22 - s.speed * 1.3 + Math.cos(phase) * pace * 3.2) * dt;
    s.swing += s.speed * dt;
    if (lamp.current) lamp.current.rotation.set(s.swing * 0.7, 0, s.swing);
    // When the machine takes the light, it takes this one too.
    const lit = (1 - smooth(0.36, 0.66, emptied())) * (0.9 + 0.07 * Math.sin(t * 9.1) * Math.sin(t * 5.3) + 0.03 * Math.sin(t * 23));
    if (light.current) light.current.intensity = 3.4 * lit;
    flame.color.setRGB(9 * lit, 4.4 * lit, 1.3 * lit);
    halo.uniforms.uOn.value = lit;

    root.current.position.copy(at);
    // Out of the way in first person, and whenever the camera passes close by.
    const near = Math.hypot(camera.position.x - at.x, camera.position.z - at.z);
    seen.current.visible = near > 1.5 && (film.p > 0.84 || useFilm.getState().view === "third" || near > 2.4) && !(film.p > 0.5 && film.p < 0.84);
  });

  const g = assets.traveller;
  return (
    <group ref={root}>
      <pointLight ref={light} position={LAMP} color="#ff9a4a" distance={11} decay={1.8} />
      <group ref={seen}>
        <group ref={body}>
          <mesh geometry={g.cloak} material={m.cloak} castShadow />
          <mesh geometry={g.mantle} material={m.mantle} castShadow />
          <mesh geometry={g.body} material={m.dark} castShadow />
          <mesh geometry={branch} material={m.wood} castShadow />
          <group ref={lamp} position={[0.605, 1.802, -0.4]}>
            <mesh geometry={assets.machine.lantern} material={m.iron} />
            <mesh position-y={-0.155} material={flame} scale={[1, 1.7, 1]}>
              <sphereGeometry args={[0.017, 12, 10]} />
            </mesh>
            <mesh position-y={-0.155} material={halo} renderOrder={5}>
              <planeGeometry args={[0.95, 0.95]} />
            </mesh>
          </group>
        </group>
        {[-1, 1].map((s, i) => (
          <group key={s} ref={(x) => void (hips.current[i] = x)} position={[s * 0.095, 0.93, 0]}>
            <mesh geometry={g.thigh} material={m.dark} castShadow />
            <group ref={(x) => void (knees.current[i] = x)} position-y={-0.45}>
              <mesh geometry={g.shin} material={m.dark} castShadow />
            </group>
          </group>
        ))}
      </group>
    </group>
  );
}
