"use client";
import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import {
  AgXToneMapping, DepthTexture, HalfFloatType, LinearFilter, Matrix4, NoToneMapping, PerspectiveCamera, ShaderMaterial, UnsignedIntType, Vector2, Vector3,
  WebGLRenderTarget,
} from "three";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { FullScreenQuad } from "three/addons/postprocessing/Pass.js";
import { HALL, SLOT, WELL } from "./room.ts";
import { sunDirection } from "./Hall";

const vertexShader = "varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }";

/** Air: light scattering in the hall, marched from the camera to whatever it is looking at. */
const air = () =>
  new ShaderMaterial({
    vertexShader,
    depthTest: false, depthWrite: false,
    defines: { STEPS: 22 },
    uniforms: {
      tColor: { value: null }, tDepth: { value: null }, uInverse: { value: new Matrix4() }, uEye: { value: new Vector3() }, uSun: { value: sunDirection },
      uTime: { value: 0 },
    },
    fragmentShader: /* glsl */ `
      varying vec2 vUv;
      uniform sampler2D tColor, tDepth;
      uniform mat4 uInverse;
      uniform vec3 uEye, uSun;
      uniform float uTime;
      float swirl(vec3 p) {
        p.y -= uTime * 0.03;
        float a = sin(p.x * 1.3 + sin(p.z * 0.7 + uTime * 0.05) * 1.6) * sin(p.y * 1.1 + p.z * 0.45);
        float b = sin(p.x * 3.1 - p.z * 1.7 + uTime * 0.06) * sin(p.y * 2.6 + 1.3);
        return 1.0 + a * 0.28 + b * 0.16;
      }
      void main() {
        vec4 color = texture2D(tColor, vUv);
        vec4 p = uInverse * vec4(vUv * 2.0 - 1.0, texture2D(tDepth, vUv).r * 2.0 - 1.0, 1.0);
        vec3 ray = p.xyz / p.w - uEye;
        float far = length(ray);
        ray /= far;
        // Stop at the far wall: the sky has its own air.
        if (ray.z < 0.0) far = min(far, (${HALL.far.toFixed(1)} - uEye.z) / ray.z);
        far = min(far, 80.0);
        float stride = far / float(STEPS);
        float jitter = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))) + fract(uTime * 7.0) * 0.618);
        float c = dot(ray, uSun);
        float g = 0.72;
        float phase = 0.35 + 0.32 * (1.0 - g * g) / pow(1.0 + g * g - 2.0 * g * c, 1.5);
        float sun = 0.0, well = 0.0;
        for (int i = 0; i < STEPS; i++) {
          vec3 q = uEye + ray * stride * (float(i) + jitter);
          vec3 s = q + uSun * ((${HALL.far.toFixed(1)} - q.z) / uSun.z);
          float soft = 0.04 + (q.z - ${HALL.far.toFixed(1)}) * 0.0035;
          float lit = smoothstep(${SLOT.half.toFixed(2)} + soft, ${SLOT.half.toFixed(2)} - soft, abs(s.x)) * step(s.y, ${SLOT.y1.toFixed(1)});
          float m = swirl(q);
          sun += lit * m;
          float drop = ${HALL.height.toFixed(1)} - q.y;
          float open = 0.5 + drop * 0.16;
          well += smoothstep(${WELL.half.toFixed(2)} + open, ${WELL.half.toFixed(2)} - open * 0.8, abs(q.x))
            * smoothstep(${((WELL.z1 - WELL.z0) / 2).toFixed(2)} + open, ${((WELL.z1 - WELL.z0) / 2).toFixed(2)} - open * 0.8, abs(q.z - ${((WELL.z0 + WELL.z1) / 2).toFixed(2)}))
            * m / (1.0 + drop * 0.12);
        }
        vec3 haze = vec3(0.004, 0.004, 0.0045) * (1.0 - exp(-far * 0.05));
        color.rgb = color.rgb * exp(-far * 0.006)
          + vec3(1.0, 0.63, 0.35) * sun * stride * phase * 0.0052
          + vec3(0.62, 0.78, 1.0) * well * stride * 0.006
          + haze;
        gl_FragColor = color;
      }`,
  });

/** Focus, then bloom, then film: tone, vignette and grain. */
const focus = () =>
  new ShaderMaterial({
    vertexShader,
    depthTest: false, depthWrite: false,
    uniforms: { tColor: { value: null }, tDepth: { value: null }, uNear: { value: 0.1 }, uFar: { value: 400 }, uFocus: { value: 5 }, uAperture: { value: 0.02 }, uTexel: { value: new Vector2() } },
    fragmentShader: /* glsl */ `
      varying vec2 vUv;
      uniform sampler2D tColor, tDepth;
      uniform float uNear, uFar, uFocus, uAperture;
      uniform vec2 uTexel;
      float depthAt(vec2 uv) { float z = texture2D(tDepth, uv).r * 2.0 - 1.0; return 2.0 * uNear * uFar / (uFar + uNear - z * (uFar - uNear)); }
      float spread(float d) { return clamp(abs(d - uFocus) / d * uAperture * 900.0, 0.0, 11.0); }
      void main() {
        float d = depthAt(vUv);
        float r = spread(d);
        vec3 sum = texture2D(tColor, vUv).rgb;
        float total = 1.0;
        float turn = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) * 6.2831;
        for (int i = 1; i <= 26; i++) {
          float k = sqrt(float(i) / 26.0);
          float a = float(i) * 2.39996 + turn;
          vec2 uv = vUv + vec2(cos(a), sin(a)) * k * 11.0 * uTexel;
          float e = depthAt(uv);
          float s = spread(e);
          if (e > d) s = min(s, r * 1.5);
          float w = smoothstep(k * 11.0 - 1.2, k * 11.0 + 0.6, s);
          sum += min(texture2D(tColor, uv).rgb, vec3(12.0)) * w;
          total += w;
        }
        gl_FragColor = vec4(sum / total, 1.0);
      }`,
  });

const finish = () =>
  new ShaderMaterial({
    vertexShader,
    depthTest: false, depthWrite: false,
    uniforms: { tColor: { value: null }, uTime: { value: 0 }, uFade: { value: 0 }, uAspect: { value: 1 } },
    fragmentShader: /* glsl */ `
      varying vec2 vUv;
      uniform sampler2D tColor;
      uniform float uTime, uFade, uAspect;
      float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
      void main() {
        vec3 c = texture2D(tColor, vUv).rgb;
        vec2 o = (vUv - 0.5) * vec2(uAspect, 1.0) / max(uAspect, 1.0);
        c *= (1.0 - dot(o, o) * 1.15) * uFade;
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        // AgX is gentle. Put back the contrast of a print.
        gl_FragColor.rgb = pow(gl_FragColor.rgb, vec3(1.16)) * 1.1;
        #include <colorspace_fragment>
        float grain = hash(gl_FragCoord.xy + fract(uTime * 13.7) * 311.0) + hash(gl_FragCoord.yx + fract(uTime * 9.1) * 173.0) - 1.0;
        gl_FragColor.rgb += grain * 0.022;
      }`,
  });

export const lens = { focus: 8, aperture: 0.012, fade: 0 };

export function Lens({ samples, depthOfField, exposure }: { samples: number; depthOfField: boolean; exposure: number }) {
  const { gl, scene, camera, size, viewport } = useThree();
  const w = Math.max(2, Math.round(size.width * viewport.dpr));
  const h = Math.max(2, Math.round(size.height * viewport.dpr));
  const fade = useRef(0);
  const p = useMemo(() => {
    const make = (extra = {}) => new WebGLRenderTarget(4, 4, { type: HalfFloatType, minFilter: LinearFilter, magFilter: LinearFilter, depthBuffer: false, ...extra });
    const depth = new DepthTexture(4, 4, UnsignedIntType);
    const main = make({ samples, depthBuffer: true, depthTexture: depth });
    const bloom = new UnrealBloomPass(new Vector2(4, 4), 0.07, 0.6, 1.6);
    return { main, a: make(), b: make(), bloom, air: air(), focus: focus(), finish: finish(), quad: new FullScreenQuad() };
  }, [samples]);
  useEffect(() => {
    p.main.setSize(w, h);
    p.a.setSize(w, h);
    p.b.setSize(w, h);
    p.bloom.setSize(w / 2, h / 2);
  }, [p, w, h]);
  useEffect(() => () => {
    for (const x of [p.main, p.a, p.b]) x.dispose();
    for (const x of [p.air, p.focus, p.finish, p.bloom]) x.dispose();
  }, [p]);

  // A positive priority takes over drawing from React Three Fiber.
  useFrame(({ clock }, dt) => {
    if (!(camera instanceof PerspectiveCamera)) return;
    const time = clock.elapsedTime;
    gl.toneMapping = NoToneMapping;
    gl.setRenderTarget(p.main);
    gl.clear();
    gl.render(scene, camera);

    const draw = (m: ShaderMaterial, to: WebGLRenderTarget | null) => {
      p.quad.material = m;
      gl.setRenderTarget(to);
      p.quad.render(gl);
    };
    const u = p.air.uniforms;
    u.tColor.value = p.main.texture;
    u.tDepth.value = p.main.depthTexture;
    u.uInverse.value.multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse);
    u.uEye.value.copy(camera.position);
    u.uTime.value = time;
    draw(p.air, p.a);
    let from = p.a;
    if (depthOfField) {
      const f = p.focus.uniforms;
      f.tColor.value = from.texture;
      f.tDepth.value = p.main.depthTexture;
      f.uNear.value = camera.near;
      f.uFar.value = camera.far;
      f.uFocus.value = lens.focus;
      f.uAperture.value = lens.aperture;
      f.uTexel.value.set(h / 900 / w, 1 / 900);
      draw(p.focus, p.b);
      from = p.b;
    }
    p.bloom.render(gl, p.main, from, dt, false);

    fade.current += (lens.fade - fade.current) * (1 - Math.exp(-dt * 1.6));
    const g = p.finish.uniforms;
    g.tColor.value = from.texture;
    g.uTime.value = time;
    g.uFade.value = fade.current;
    g.uAspect.value = w / h;
    gl.toneMapping = AgXToneMapping;
    gl.toneMappingExposure = exposure;
    draw(p.finish, null);
    gl.toneMapping = NoToneMapping;
  }, 1);
  return null;
}
