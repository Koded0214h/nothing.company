"use client";
import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import {
  AgXToneMapping, DepthTexture, HalfFloatType, LinearFilter, Matrix4, NoToneMapping, PerspectiveCamera, ShaderMaterial, UnsignedIntType, Vector2, Vector3, Vector4,
  WebGLRenderTarget, type Material, type Scene,
} from "three";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { FullScreenQuad } from "three/addons/postprocessing/Pass.js";
import { HALL, SLOT, WELL } from "./room.ts";
import { sunDirection } from "./Hall";
import { DIVE, film, nothing, opening } from "./state";

const vertexShader = "varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }";

/** Air: light scattering in the hall, marched from the camera to whatever it is looking at. */
const air = () =>
  new ShaderMaterial({
    vertexShader,
    depthTest: false, depthWrite: false,
    defines: { STEPS: 22 },
    uniforms: {
      tColor: { value: null }, tDepth: { value: null }, uInverse: { value: new Matrix4() }, uEye: { value: new Vector3() }, uSun: { value: sunDirection },
      uTime: { value: 0 }, uVoid: { value: new Vector4() }, uVoidAt: { value: new Vector3() }, uThick: { value: 1 }, uHall: { value: 1 }, uAspect: { value: 1 },
    },
    fragmentShader: /* glsl */ `
      varying vec2 vUv;
      uniform sampler2D tColor, tDepth;
      uniform vec4 uVoid; // place on screen, size on screen, size in metres
      uniform vec3 uVoidAt;
      uniform float uAspect, uThick, uHall;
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
        // Light bends around the void, so everything behind it is pulled into a ring.
        vec2 off = (vUv - uVoid.xy) * vec2(uAspect, 1.0);
        float r = length(off) / max(uVoid.z, 1e-5);
        float bend = uVoid.z > 0.0 ? 1.15 / max(r * r, 0.2) * smoothstep(5.0, 1.0, r) : 0.0;
        // In the vault, whatever stands in front of the void stays in front of it.
        vec4 near = uInverse * vec4(vUv * 2.0 - 1.0, texture2D(tDepth, vUv).r * 2.0 - 1.0, 1.0);
        bool ahead = uHall < 0.5 && length(near.xyz / near.w - uEye) < distance(uEye, uVoidAt) - uVoid.w;
        if (ahead) bend = 0.0;
        vec2 uv = uVoid.z > 0.0 ? clamp(uVoid.xy + off * (1.0 - bend) / vec2(uAspect, 1.0), 0.001, 0.999) : vUv;
        vec4 color = texture2D(tColor, uv);
        vec4 p = uInverse * vec4(vUv * 2.0 - 1.0, texture2D(tDepth, uv).r * 2.0 - 1.0, 1.0);
        float gone = uVoid.z > 0.0 && !ahead ? smoothstep(1.0 + 0.004 / uVoid.z, 1.0 - 0.004 / uVoid.z, r) : 0.0;
        vec3 ray = p.xyz / p.w - uEye;
        float far = length(ray);
        ray /= far;
        if (gone > 0.5) far = min(far, distance(uEye, uVoidAt));
        // Stop at the far wall: the sky has its own air.
        if (ray.z < 0.0 && uHall > 0.5) far = min(far, (${HALL.far.toFixed(1)} - uEye.z) / ray.z);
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
        // A thin line of light that never gets away.
        float edge = uVoid.z > 0.0 && uHall > 0.5 ? exp(-pow((r - 1.045) / 0.028, 2.0)) * 1.5 + exp(-max(r - 1.0, 0.0) * 5.0) * 0.12 * step(1.0, r) : 0.0;
        color.rgb = mix(color.rgb, vec3(0.0), gone) + vec3(1.0, 0.72, 0.46) * edge;
        sun *= 1.0 - gone * 0.93;
        well *= 1.0 - gone * 0.93;
        sun *= uHall;
        well *= uHall;
        haze *= uHall;
        color.rgb = color.rgb * exp(-far * 0.006 * uHall)
          + vec3(1.0, 0.63, 0.35) * sun * stride * phase * 0.0052 * uThick
          + vec3(0.62, 0.78, 1.0) * well * stride * 0.006
          + haze;
        color.rgb *= 1.0 - gone * (uHall > 0.5 ? 0.9 : 1.0);
        // Distance travels on with the colour, bent the same way, for the focus pass.
        gl_FragColor = vec4(color.rgb, gone > 0.5 ? distance(uEye, uVoidAt) : length(p.xyz / p.w - uEye));
      }`,
  });

/** Focus, then bloom, then film: tone, vignette and grain. */
const focus = () =>
  new ShaderMaterial({
    vertexShader,
    depthTest: false, depthWrite: false,
    uniforms: { tColor: { value: null }, uFocus: { value: 5 }, uAperture: { value: 0.02 }, uTexel: { value: new Vector2() } },
    fragmentShader: /* glsl */ `
      varying vec2 vUv;
      uniform sampler2D tColor; // distance in alpha
      uniform float uFocus, uAperture;
      uniform vec2 uTexel;
      float spread(float d) { return clamp(abs(d - uFocus) / d * uAperture * 900.0, 0.0, 11.0); }
      void main() {
        vec4 here = texture2D(tColor, vUv);
        float d = here.a;
        float r = spread(d);
        vec3 sum = here.rgb;
        float total = 1.0;
        float turn = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) * 6.2831;
        for (int i = 1; i <= 26; i++) {
          float k = sqrt(float(i) / 26.0);
          float a = float(i) * 2.39996 + turn;
          vec2 uv = vUv + vec2(cos(a), sin(a)) * k * 11.0 * uTexel;
          vec4 there = texture2D(tColor, uv);
          float e = there.a;
          float s = spread(e);
          if (e > d) s = min(s, r * 1.5);
          float w = smoothstep(k * 11.0 - 1.2, k * 11.0 + 0.6, s);
          sum += min(there.rgb, vec3(12.0)) * w;
          total += w;
        }
        gl_FragColor = vec4(sum / total, smoothstep(0.8, 3.0, r));
      }`,
  });

/** The focus pass trades detail for noise. A small blur, only where the picture is already soft, takes the noise out. */
const soften = () =>
  new ShaderMaterial({
    vertexShader,
    depthTest: false, depthWrite: false,
    uniforms: { tColor: { value: null }, uTexel: { value: new Vector2() } },
    fragmentShader: /* glsl */ `
      varying vec2 vUv;
      uniform sampler2D tColor;
      uniform vec2 uTexel;
      void main() {
        vec4 c = texture2D(tColor, vUv);
        // Sharp already, which most of the picture is.
        if (c.a < 0.01) { gl_FragColor = vec4(c.rgb, 1.0); return; }
        vec3 sum = c.rgb;
        float total = 1.0;
        for (int x = -2; x <= 2; x++) for (int y = -2; y <= 2; y++) {
          if (x == 0 && y == 0) continue;
          vec4 s = texture2D(tColor, vUv + vec2(x, y) * uTexel);
          float w = s.a * exp(-float(x * x + y * y) * 0.22);
          sum += s.rgb * w;
          total += w;
        }
        gl_FragColor = vec4(mix(c.rgb, sum / total, c.a), 1.0);
      }`,
  });

const finish = () =>
  new ShaderMaterial({
    vertexShader,
    depthTest: false, depthWrite: false,
    uniforms: { tColor: { value: null }, uTime: { value: 0 }, uFade: { value: 0 }, uAspect: { value: 1 }, uVoid: { value: new Vector4() }, uIris: { value: 1 },
      tDepth: { value: null }, uInverse: { value: new Matrix4() }, uEye: { value: new Vector3() }, uFront: { value: 0 } },
    fragmentShader: /* glsl */ `
      varying vec2 vUv;
      uniform sampler2D tColor;
      uniform float uTime, uFade, uAspect, uIris, uFront;
      uniform sampler2D tDepth;
      uniform mat4 uInverse;
      uniform vec3 uEye;
      uniform vec4 uVoid;
      float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
      void main() {
        vec3 c = texture2D(tColor, vUv).rgb;
        // Not even glow or rain gets into the void.
        if (uVoid.z > 0.0) c *= 1.0 - smoothstep(1.0, 1.0 - min(0.5, 0.006 / uVoid.z), length((vUv - uVoid.xy) * vec2(uAspect, 1.0)) / uVoid.z) * 0.97;
        // Coming out on the other side, the world opens from a point.
        float lid = length((vUv - 0.5) * vec2(uAspect, 1.0)) / (0.5 * length(vec2(uAspect, 1.0)));
        c *= uIris >= 1.0 ? 1.0 : smoothstep(uIris * 1.15, uIris * 1.15 - 0.03, lid) * step(0.001, uIris);
        // The opening: the picture develops from the far end of the hall towards the eye, grain by grain.
        if (uFront > 0.0) {
          vec4 p = uInverse * vec4(vec3(vUv, texture2D(tDepth, vUv).r) * 2.0 - 1.0, 1.0);
          vec3 at = p.xyz / p.w;
          float far = min(distance(at, uEye), 300.0);
          // Grains a few pixels wide at any distance.
          vec3 g = floor(at * exp2(floor(log2(320.0 / far))));
          float speck = hash(g.xy + g.z * 17.31);
          float past = far - uFront - speck * min(4.0, uFront * 0.3);
          c *= smoothstep(0.0, 0.7, past);
          c += vec3(1.0, 0.56, 0.26) * exp(-past * past * 2.0) * step(0.45, speck) * step(far, 290.0) * 0.55;
        }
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

/** Drawn over the finished picture. Its shader has to check the depth itself. */
export const overlay = { scene: null as Scene | null, /** The same, for the vault. */ word: null as Scene | null, depth: { value: null as DepthTexture | null }, size: { value: new Vector2() } };
/** What Film.tsx compiles before the first frame. */
export const warm: { passes: Material[]; last: Material | null; target: WebGLRenderTarget | null; flat: WebGLRenderTarget | null } = { passes: [], last: null, target: null, flat: null };
export const lens = { focus: 8, aperture: 0.012, fade: 1, air: 1, iris: 1 };

export function Lens({ samples, depthOfField, exposure }: { samples: number; depthOfField: boolean; exposure: number }) {
  const { gl, scene, camera, size, viewport } = useThree();
  const w = Math.max(2, Math.round(size.width * viewport.dpr));
  const h = Math.max(2, Math.round(size.height * viewport.dpr));
  const fade = useRef(1);
  const half = (extra = {}) => new WebGLRenderTarget(4, 4, { type: HalfFloatType, minFilter: LinearFilter, magFilter: LinearFilter, depthBuffer: false, ...extra });
  // Only this one depends on quality. Making the rest again would rebuild their shaders in the middle of the film.
  const main = useMemo(() => half({ samples, depthBuffer: true, depthTexture: new DepthTexture(4, 4, UnsignedIntType) }), [samples]);
  const rest = useMemo(
    () => ({
      a: half(), b: half(), bloom: new UnrealBloomPass(new Vector2(4, 4), 0.07, 0.6, 1.6), air: air(), focus: focus(), soften: soften(), finish: finish(),
      quad: new FullScreenQuad(), spot: new Vector3(),
    }),
    [],
  );
  const p = useMemo(() => ({ main, ...rest }), [main, rest]);
  useEffect(() => {
    main.setSize(w, h);
    rest.a.setSize(w, h);
    rest.b.setSize(w, h);
    rest.bloom.setSize(w / 2, h / 2);
  }, [main, rest, w, h]);
  useEffect(() => () => main.dispose(), [main]);
  useEffect(() => () => {
    for (const x of [rest.a, rest.b, rest.air, rest.focus, rest.soften, rest.finish, rest.bloom]) x.dispose();
  }, [rest]);

  useEffect(() => {
    const b = p.bloom;
    warm.passes = [p.air, p.focus, p.soften, b.materialHighPassFilter, ...b.separableBlurMaterials, b.compositeMaterial, b.blendMaterial];
    warm.last = p.finish;
    warm.target = p.main;
    warm.flat = p.a;
  }, [p]);

  // A positive priority takes over drawing from React Three Fiber.
  useFrame(({ clock }, dt) => {
    if (!opening.real || !(camera instanceof PerspectiveCamera)) return;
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
    u.uAspect.value = w / h;
    u.uThick.value = lens.air;
    u.uHall.value = film.v > DIVE ? 0 : 1;
    u.uVoidAt.value.copy(nothing.at);
    const spot = p.spot.copy(nothing.at).project(camera);
    const away = camera.position.distanceTo(nothing.at);
    const ahead = spot.z < 1 && nothing.radius > 0.004;
    u.uVoid.value.set(spot.x * 0.5 + 0.5, spot.y * 0.5 + 0.5, ahead ? nothing.radius / away / (2 * Math.tan((camera.fov * Math.PI) / 360)) : 0, nothing.radius);
    draw(p.air, p.a);
    let from = p.a;
    if (depthOfField) {
      const f = p.focus.uniforms;
      f.tColor.value = from.texture;
      f.uFocus.value = lens.focus;
      f.uAperture.value = lens.aperture;
      f.uTexel.value.set(h / 900 / w, 1 / 900);
      draw(p.focus, p.b);
      p.soften.uniforms.tColor.value = p.b.texture;
      p.soften.uniforms.uTexel.value.set(1 / w, 1 / h);
      draw(p.soften, p.a);
    }
    // Rain goes on after focusing: streaks this fine would only blur into blobs.
    // So does a word on its way into the void, or the void would bend it before it had moved.
    const over = film.v > DIVE ? overlay.word : overlay.scene;
    if (over) {
      overlay.depth.value = p.main.depthTexture;
      overlay.size.value.set(w, h);
      gl.autoClear = false;
      gl.setRenderTarget(from);
      gl.render(over, camera);
      gl.autoClear = true;
    }
    // Glow would turn a white room into fog.
    p.bloom.strength = film.v > DIVE ? 0 : 0.07;
    p.bloom.render(gl, p.main, from, dt, false);

    fade.current += (lens.fade - fade.current) * (1 - Math.exp(-dt * 1.6));
    const g = p.finish.uniforms;
    g.tColor.value = from.texture;
    g.uTime.value = time;
    g.uFade.value = fade.current;
    g.uAspect.value = w / h;
    g.uIris.value = lens.iris;
    g.uFront.value = opening.front;
    g.tDepth.value = p.main.depthTexture;
    g.uInverse.value.copy(u.uInverse.value);
    g.uEye.value.copy(camera.position);
    g.uVoid.value.copy(u.uVoid.value);
    if (film.v > DIVE) g.uVoid.value.z = 0;
    gl.toneMapping = AgXToneMapping;
    gl.toneMappingExposure = exposure;
    draw(p.finish, null);
    gl.toneMapping = NoToneMapping;
  }, 1);
  return null;
}
