"use client";
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef, type RefObject } from "react";
import { Color, DoubleSide, Group, MeshStandardMaterial, Vector3, type Texture } from "three";
import type { Assets } from "./assets";
import { film, useFilm } from "./state";
import { smooth, walker } from "./path";

/** Sunlight grazing an edge is far brighter than the frame and thinner than a pixel, which breaks into dashes. */
const SOFT_RIM = "outgoingLight = min(outgoingLight, vec3(0.5, 0.36, 0.25));\n#include <opaque_fragment>";
const plain = (color: string, roughness: number) => {
  const m = new MeshStandardMaterial({ color, roughness });
  m.onBeforeCompile = (s) => void (s.fragmentShader = s.fragmentShader.replace("#include <opaque_fragment>", SOFT_RIM));
  m.customProgramCacheKey = () => "film-plain";
  return m;
};

const cloth = (color: string, sway: { value: Vector3 }) => {
  const m = new MeshStandardMaterial({ color: new Color(color), roughness: 0.96, side: DoubleSide });
  m.onBeforeCompile = (s) => {
    s.uniforms.uSway = sway;
    s.vertexShader = s.vertexShader
      .replace("#include <common>", "#include <common>\nuniform vec3 uSway;\nvarying vec3 vOwn;")
      .replace(
        "#include <begin_vertex>",
        /* glsl */ `#include <begin_vertex>
        // The skirt follows the stride and lags behind it.
        float hang = pow(clamp((1.02 - position.y) / 0.66, 0.0, 1.0), 1.6);
        transformed.z += hang * (uSway.x * sign(position.x) * smoothstep(0.0, 0.16, abs(position.x)) + uSway.y);
        transformed.x += hang * uSway.z;
        vOwn = position;`,
      );
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vOwn;\nfloat grain(vec3 p) { return fract(sin(dot(floor(p), vec3(12.9, 78.2, 37.7))) * 43758.5); }")
      .replace("#include <color_fragment>", "#include <color_fragment>\ndiffuseColor.rgb *= 0.82 + 0.36 * grain(vOwn * 420.0);")
      // Wool catches light at its edges.
      .replace("#include <opaque_fragment>", `float nap = pow(1.0 - abs(dot(normalize(vViewPosition), normal)), 3.0);\noutgoingLight += nap * irradianceNap;\n${SOFT_RIM}`)
      .replace("#include <lights_fragment_end>", "#include <lights_fragment_end>\nvec3 irradianceNap = reflectedLight.indirectDiffuse * 2.5;");
  };
  return m;
};

/** The visitor, seen from behind. Their stride comes from distance covered, so it always matches the scroll. */
export function Visitor({ assets, env, root }: { assets: Assets; env: Texture | null; root: RefObject<Group | null> }) {
  const body = useRef<Group>(null);
  const legs = useRef<(Group | null)[]>([]);
  const q = useRef({ z: NaN, phase: 0, pace: 0, show: 1 });
  const at = useMemo(() => new Vector3(), []);
  const sway = useMemo(() => ({ value: new Vector3() }), []);
  const m = useMemo(
    () => ({
      coat: cloth("#1b1a1c", sway),
      legs: plain("#131316", 0.95),
      skin: plain("#8a5f47", 0.62),
      hair: plain("#120e0c", 0.5),
      shoe: plain("#0e0c0b", 0.3),
    }),
    [sway],
  );
  useEffect(() => {
    for (const x of Object.values(m)) {
      x.envMap = env;
      x.envMapIntensity = 0.9;
      x.needsUpdate = true;
    }
  }, [env, m]);

  useFrame(({ camera, clock }, rawDt) => {
    if (!root.current || !body.current) return;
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
    legs.current.forEach((leg, i) => {
      if (leg) leg.rotation.x = (i ? -1 : 1) * swing * 0.36 * pace;
    });
    sway.value.set(swing * 0.05 * pace, Math.abs(moved) > 0 ? 0.03 * pace : 0, Math.cos(phase) * 0.012 * pace);
    const t = clock.elapsedTime;
    body.current.position.y = Math.abs(Math.cos(phase)) * 0.026 * pace - 0.013 * pace;
    body.current.rotation.set(-0.012 * pace, swing * 0.035 * pace, Math.cos(phase) * 0.012 * pace + Math.sin(t * 0.5) * 0.002);
    root.current.position.copy(at);
    // Out of the way in first person, and whenever the camera passes close by.
    const near = Math.hypot(camera.position.x - at.x, camera.position.z - at.z);
    root.current.visible = near > 1.5 && (film.p > 0.84 || useFilm.getState().view === "third" || near > 2.4) && !(film.p > 0.5 && film.p < 0.84);
  });

  return (
    <group ref={root}>
      <group ref={body}>
        <mesh geometry={assets.figure.coat} material={m.coat} castShadow receiveShadow />
        <mesh geometry={assets.figure.head} material={m.skin} castShadow receiveShadow />
        <mesh geometry={assets.figure.hair} material={m.hair} castShadow receiveShadow />
      </group>
      {[-1, 1].map((s, i) => (
        <group key={s} ref={(g) => void (legs.current[i] = g)} position={[s * 0.092, 0.94, 0]}>
          <mesh geometry={assets.figure.leg} material={m.legs} castShadow receiveShadow />
          <mesh geometry={assets.figure.shoe} material={m.shoe} castShadow receiveShadow />
        </group>
      ))}
    </group>
  );
}
