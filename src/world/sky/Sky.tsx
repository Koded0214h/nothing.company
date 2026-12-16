"use client";
import { Environment } from "@react-three/drei";
import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import { BackSide, Color, DirectionalLight, Matrix4, Mesh, Object3D, ShaderMaterial, Vector3 } from "three";
import { player } from "@/engine/player/player";

/** Late afternoon, from the south-west. It never moves: nothing here does. */
export const SUN = new Vector3(-0.72, 0.5, 0.48).normalize();
const HAZE = "#ecc9a0";

const skyMaterial = () =>
  new ShaderMaterial({
    side: BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uLow: { value: new Color("#f3cf9f") },
      uMid: { value: new Color("#8dbdb4") },
      uHigh: { value: new Color("#1f6480") },
      uSun: { value: SUN },
    },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uLow, uMid, uHigh, uSun;
      varying vec3 vDir;
      void main() {
        vec3 d = normalize(vDir);
        float h = max(d.y, 0.0);
        vec3 c = mix(uLow, uMid, smoothstep(0.0, 0.24, h));
        c = mix(c, uHigh, smoothstep(0.14, 0.72, h));
        float s = max(dot(d, uSun), 0.0);
        c += vec3(1.0, 0.78, 0.5) * (pow(s, 6.0) * 0.16 + pow(s, 60.0) * 0.35);
        c += vec3(1.0, 0.92, 0.78) * smoothstep(0.9994, 0.9997, s) * 3.0;
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });

export function Sky({ shadow }: { shadow: number }) {
  const dome = useRef<Mesh>(null);
  const light = useRef<DirectionalLight>(null);
  const target = useMemo(() => new Object3D(), []);
  const material = useMemo(skyMaterial, []);
  const gl = useThree((s) => s.gl);
  const t = useMemo(() => {
    const m = new Matrix4().lookAt(SUN, new Vector3(), new Vector3(0, 1, 0));
    return { m, inverse: m.clone().invert(), v: new Vector3() };
  }, []);

  useEffect(() => {
    const l = light.current;
    if (!l) return;
    l.shadow.mapSize.set(shadow, shadow);
    l.shadow.map?.dispose();
    l.shadow.map = null;
  }, [shadow, gl]);

  useFrame(({ camera }) => {
    dome.current?.position.copy(camera.position);
    const l = light.current;
    if (!l) return;
    // Follow the visitor in whole texels, otherwise shadow edges crawl.
    const texel = (EXTENT * 2) / shadow;
    t.v.set(player.position.x * 0.6, 0, player.position.z * 0.6 + 2).applyMatrix4(t.inverse);
    t.v.x = Math.round(t.v.x / texel) * texel;
    t.v.y = Math.round(t.v.y / texel) * texel;
    t.v.applyMatrix4(t.m);
    target.position.copy(t.v);
    target.updateMatrixWorld();
    l.position.copy(t.v).addScaledVector(SUN, 70);
  }, -10);

  return (
    <>
      <fog attach="fog" args={[HAZE, 70, 420]} />
      <mesh ref={dome} material={material} renderOrder={-1} frustumCulled={false}>
        <sphereGeometry args={[600, 32, 24]} />
      </mesh>
      <primitive object={target} />
      <directionalLight
        ref={light}
        target={target}
        color="#ffd9a3"
        intensity={4.3}
        castShadow
        shadow-bias={-0.0004}
        shadow-normalBias={0.04}
        shadow-radius={2}
      >
        <orthographicCamera attach="shadow-camera" args={[-EXTENT, EXTENT, EXTENT, -EXTENT, 1, 150]} />
      </directionalLight>
      {/* Shade leans violet. Sky light alone is teal and turns the red walls brown. */}
      <hemisphereLight args={["#cfc3ee", "#e9b596", 1.55]} />
      <Environment frames={1} resolution={128} environmentIntensity={0.55}>
        <mesh material={material}>
          <sphereGeometry args={[50, 32, 24]} />
        </mesh>
        <mesh rotation-x={-Math.PI / 2} position-y={-2}>
          <circleGeometry args={[49, 32]} />
          <meshBasicMaterial color="#b89270" />
        </mesh>
      </Environment>
    </>
  );
}
const EXTENT = 36;
