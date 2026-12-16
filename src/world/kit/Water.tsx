"use client";
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo } from "react";
import { Color, PlaneGeometry, ShaderMaterial } from "three";
import { Reflector } from "three/addons/objects/Reflector.js";

const shader = {
  name: "StillWater",
  uniforms: {
    color: { value: null },
    tDiffuse: { value: null },
    textureMatrix: { value: null },
    uTime: { value: 0 },
    uDeep: { value: new Color("#1f5f69") },
  },
  vertexShader: /* glsl */ `
    uniform mat4 textureMatrix;
    varying vec4 vMirror;
    varying vec3 vAt;
    void main() {
      vMirror = textureMatrix * vec4(position, 1.0);
      vAt = (modelMatrix * vec4(position, 1.0)).xyz;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform vec3 uDeep;
    uniform float uTime;
    varying vec4 vMirror;
    varying vec3 vAt;
    void main() {
      vec2 p = vAt.xz;
      vec2 ripple = vec2(
        sin(p.x * 2.1 + p.y * 1.3 + uTime * 0.7) + sin(p.x * -3.7 + p.y * 2.9 + uTime * 1.1) * 0.5,
        sin(p.y * 2.6 - p.x * 1.1 + uTime * 0.6) + sin(p.y * 4.3 + p.x * 2.2 - uTime * 0.9) * 0.5);
      vec3 eye = normalize(cameraPosition - vAt);
      vec2 uv = vMirror.xy / vMirror.w + ripple * 0.0011;
      float fresnel = 0.28 + 0.72 * pow(1.0 - max(eye.y, 0.0), 2.4);
      gl_FragColor = vec4(mix(uDeep, texture2D(tDiffuse, uv).rgb, fresnel), 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
};

/** A still pool. With no reflection budget it falls back to a plain glossy surface. */
export function Water({ size, position, resolution }: { size: [number, number]; position: [number, number, number]; resolution: number }) {
  const [w, d] = size;
  const mirror = useMemo(() => {
    if (!resolution) return null;
    const r = new Reflector(new PlaneGeometry(w, d), {
      textureWidth: resolution,
      textureHeight: resolution,
      clipBias: 0.002,
      multisample: 2,
      shader,
    });
    r.rotation.x = -Math.PI / 2;
    return r;
  }, [w, d, resolution]);
  useEffect(() => () => {
    mirror?.dispose();
    mirror?.geometry.dispose();
  }, [mirror]);
  useFrame(({ clock }) => {
    if (mirror) (mirror.material as ShaderMaterial).uniforms.uTime.value = clock.elapsedTime;
  });
  if (mirror) return <primitive object={mirror} position={position} />;
  return (
    <mesh position={position} rotation-x={-Math.PI / 2}>
      <planeGeometry args={size} />
      <meshStandardMaterial color="#2a6670" roughness={0.08} metalness={0.4} />
    </mesh>
  );
}
