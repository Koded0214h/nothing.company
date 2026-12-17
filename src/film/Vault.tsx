"use client";
import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import { BackSide, BufferAttribute, BufferGeometry, Color, DynamicDrawUsage, Euler, Group, InstancedMesh, Matrix4, PerspectiveCamera, Points, Quaternion, Scene, ShaderMaterial, Vector3, Vector4 } from "three";
import type { Assets } from "./assets";
import { overlay } from "./Lens";
import { smooth, track, type Shot } from "./path";
import { DIVE, film, nothing } from "./state";

/** Inside the void: an endless white room, far above the hall so that neither is ever in the other's picture. */
export const VAULT = new Vector3(0, 500, 0);
const MOUTH = new Vector3(0, 502.55, -22);

/** Colour, how much it mirrors (above 0.5 is metal), and how much stone shows. */
const LOOKS = {
  stone: ["#ffffff", 0, 1],
  bronze: ["#c98a4b", 1, 0.2],
  ink: ["#4a4644", 0.28, 1],
  porcelain: ["#f2ece2", 0.34, 0],
  lacquer: ["#8a0806", 0.36, 0],
  jet: ["#020202", 0.03, 0],
} as const;
type Look = keyof typeof LOOKS;

/** The three to look at closely: meshes with their material, place, size, and the way they face at rest. */
const RELICS: { parts: [mesh: string, look: Look][]; at: [number, number, number]; size: number; turn: number; follows?: boolean }[] = [
  { parts: [["brain", "porcelain"]], at: [-4, 1.95, 2], size: 1.85, turn: 2.2 },
  { parts: [["heart", "lacquer"]], at: [-2.1, 1.8, -3.4], size: 1.95, turn: 0.15 },
  // The eye looks at whoever is looking.
  { parts: [["eye_white", "porcelain"], ["eye_iris", "bronze"], ["eye_pupil", "jet"], ["eye_veins", "lacquer"]], at: [5, 1.85, -10], size: 1.95, turn: 0.28, follows: true },
];

/** Things from tools/blender/artifacts.py, each missing something. `stands` keeps it roughly upright. */
const THINGS: { part: string; look: Look; size: number; stands?: boolean }[] = [
  { part: "chair", look: "ink", size: 1.5, stands: true },
  { part: "door", look: "stone", size: 2.5, stands: true },
  { part: "clock", look: "ink", size: 1.4, stands: true },
  { part: "phone", look: "ink", size: 1.05 },
  { part: "key", look: "bronze", size: 1.3 },
  { part: "stairs", look: "stone", size: 3.6, stands: true },
  { part: "umbrella", look: "ink", size: 1.5 },
  { part: "bell", look: "bronze", size: 1.2 },
  { part: "bulb", look: "stone", size: 0.95 },
  { part: "hourglass", look: "bronze", size: 1.15 },
  { part: "case", look: "stone", size: 1.3 },
  { part: "gramophone", look: "bronze", size: 1.5, stands: true },
  { part: "crown", look: "bronze", size: 0.95 },
  { part: "cup", look: "stone", size: 0.9 },
];
const COPIES = 5;

const way = track([
  [0.1, 0, 2.6, 15, 0, 1.9, -2, 42],
  [0.25, -0.6, 2.2, 10.5, -0.4, 1.9, -2, 40],
  [0.36, -3.0, 2.1, 6.3, -3.0, 1.85, 2, 38],
  [0.45, -2.6, 2.0, 5.9, -2.9, 1.85, 2, 38],
  [0.54, -0.95, 2.1, 1.1, -0.95, 1.8, -3.4, 38],
  [0.63, -0.7, 1.9, 0.8, -0.9, 1.8, -3.4, 38],
  [0.72, 6.1, 2.3, -5.3, 6.1, 1.65, -10, 38],
  [0.79, 6.3, 2.0, -5.6, 6.2, 1.65, -10, 38],
  [0.89, 0, 2.1, -14.4, 0, 1.66, -22, 40],
  [1, 0, 2.1, -14.8, 0, 1.66, -22, 40],
]);
const k: number[] = [];
export function shootVault(v: number, tall: boolean, out: Shot) {
  way(v, k);
  out.position.set(k[0], k[1], k[2]).add(VAULT);
  out.target.set(k[3], k[4], k[5]).add(VAULT);
  out.fov = k[6];
  if (tall) {
    // Words sit underneath on a tall screen, so the pieces go back to the middle.
    const i = v < 0.49 ? 0 : v < 0.67 ? 1 : 2;
    const on = smooth(0.28, 0.36, v) * (1 - smooth(0.79, 0.87, v));
    const shift = (RELICS[i].at[0] - k[3]) * on;
    out.position.x += shift;
    out.target.x += shift;
    out.target.y -= 0.35 * on;
  }
  out.focus = out.position.distanceTo(out.target);
  return out;
}
/** Which piece is close enough to handle, or -1. */
export const inReach = () => (film.v > 0.31 && film.v < 0.49 ? 0 : film.v >= 0.49 && film.v < 0.67 ? 1 : film.v >= 0.67 && film.v < 0.82 ? 2 : -1);

const WHITE = /* glsl */ `
  vec3 white(vec3 d) { return mix(vec3(1.35, 1.29, 1.22), vec3(3.3, 3.25, 3.2), smoothstep(-0.42, 0.34, d.y)); }`;
function relic(assets: Assets, scale: number, flip: 1 | -1, look: Look = "stone") {
  const [tint, metal, grain] = LOOKS[look];
  return new ShaderMaterial({
    uniforms: { uColor: { value: assets.wallColor }, uDetail: { value: assets.wallDetail }, uScale: { value: scale }, uFlip: { value: flip }, uTint: { value: new Color(tint) }, uMetal: { value: metal }, uGrain: { value: grain } },
    vertexShader: /* glsl */ `
      attribute float open;
      varying float vOpen;
      varying vec3 vOwn, vOwnOut, vOut, vAt;
      void main() {
        mat4 to = modelMatrix;
        #ifdef USE_INSTANCING
          to = to * instanceMatrix;
        #endif
        vOpen = open; vOwn = position; vOwnOut = normal;
        vOut = mat3(to) * normal;
        vec4 w = to * vec4(position, 1.0);
        vAt = w.xyz;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */ `
      varying float vOpen;
      varying vec3 vOwn, vOwnOut, vOut, vAt;
      uniform sampler2D uColor, uDetail;
      uniform float uScale, uFlip, uMetal, uGrain;
      uniform vec3 uTint;
      ${WHITE}
      void main() {
        vec3 w = pow(abs(normalize(vOwnOut)), vec3(4.0));
        w /= w.x + w.y + w.z;
        vec3 at = vOwn * uScale;
        vec3 scan = texture2D(uColor, at.zy).rgb * w.x + texture2D(uColor, at.xz).rgb * w.y + texture2D(uColor, at.xy).rgb * w.z;
        vec3 grit = texture2D(uDetail, at.zy).rgb * w.x + texture2D(uDetail, at.xz).rgb * w.y + texture2D(uDetail, at.xy).rgb * w.z;
        scan = mix(vec3(0.5), scan, uGrain);
        grit = mix(vec3(0.5), grit, uGrain);
        vec3 n = normalize(normalize(vOut) * vec3(1.0, uFlip, 1.0) + (grit.r - 0.5) * vec3(0.5, 0.0, 0.0) + (grit.g - 0.5) * vec3(0.0, 0.5, 0.0));
        float key = max(dot(n, normalize(vec3(-0.62, 0.6, 0.5))), 0.0);
        vec3 c = scan * mix(0.5, 1.0, vOpen) * (vec3(0.15, 0.16, 0.175) * mix(0.3, 1.0, n.y * 0.5 + 0.5) * mix(0.15, 1.0, vOpen) + vec3(1.25, 1.06, 0.88) * key * key);
        // Glazed things are smooth, so they take the light of the whole room and not just the key.
        float glazed = 1.0 - step(0.01, uGrain);
        float wrap = max(dot(n, normalize(vec3(-0.62, 0.6, 0.5))) * 0.6 + 0.4, 0.0);
        vec3 glaze = mix(0.16, 1.0, vOpen * vOpen) * (white(n) * 0.17 * (0.6 + 0.4 * n.y) + vec3(2.1, 1.98, 1.84) * wrap * wrap);
        c = mix(c, glaze, glazed) * uTint;
        vec3 ray = vAt - cameraPosition;
        float far = length(ray);
        // Polish: the white room seen in the surface, with enough dark in it to show the shape.
        vec3 eye = ray / far;
        vec3 r = reflect(eye, n);
        float bright = smoothstep(-0.55, 0.85, r.y + r.x * -0.35) * 0.9 + 0.06 + smoothstep(0.72, 0.8, dot(r, normalize(vec3(-0.62, 0.6, 0.5)))) * 0.7;
        float rim = pow(1.0 - max(dot(-eye, n), 0.0), 5.0);
        vec3 glint = white(r) * bright * mix(0.35, 1.0, vOpen) * mix(0.75, 1.15, grit.b);
        c = mix(c, glint * mix(uTint, vec3(1.0), rim) * 0.42, uMetal > 0.5 ? 0.92 : 0.0) + glint * uMetal * (uMetal > 0.5 ? 0.0 : 0.22) * (0.15 + rim);
        // One window, reflected sharply.
        c += vec3(2.6) * glazed * smoothstep(0.955, 0.975, dot(r, normalize(vec3(-0.5, 0.62, 0.6)))) * vOpen;
        // Everything dissolves into the white eventually.
        c = mix(c, white(ray / far), 1.0 - exp(-far * far * 0.0009));
        gl_FragColor = vec4(c, 1.0);
      }`,
  });
}

/** Hands a typed word to the void. `box` is where the word is on screen, so its dust starts exactly there. */
export const feed: { give: ((word: string, box: DOMRect, font: string) => void) | null; clock: { value: number } | null } = { give: null, clock: null };
const MOST = 16000;

export function Vault({ assets }: { assets: Assets }) {
  const root = useRef<Group>(null);
  const held = useRef<(Group | null)[]>([]);
  const mirrored = useRef<(Group | null)[]>([]);
  const things = useRef<(InstancedMesh | null)[]>([]);
  const { gl, size } = useThree();
  const hand = useRef({ on: false, x: 0, y: 0, spin: RELICS.map(() => [0, 0]), turn: RELICS.map((r) => [0, r.turn]) });

  // Asking for a mesh always gives one, if only an empty one, so the right file has to be named.
  const mesh = (name: string) => (name === "heart" ? assets.relics : assets.artifacts)[name];
  const m = useMemo(() => {
    const scale = { stone: 0.7, bronze: 0.9, ink: 0.9, porcelain: 1, lacquer: 1, jet: 1 };
    const all = (flip: 1 | -1) => Object.fromEntries((Object.keys(LOOKS) as Look[]).map((l) => [l, relic(assets, scale[l], flip, l)])) as Record<Look, ShaderMaterial>;
    return { real: all(1), below: all(-1) };
  }, [assets]);
  const sky = useMemo(
    () =>
      new ShaderMaterial({
        side: BackSide, depthWrite: false,
        vertexShader: "varying vec3 vD; void main() { vD = position; vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.0); gl_Position = p.xyww; }",
        fragmentShader: `varying vec3 vD; ${WHITE} void main() { gl_FragColor = vec4(white(normalize(vD)), 1.0); }`,
      }),
    [],
  );
  const floor = useMemo(
    () =>
      new ShaderMaterial({
        transparent: true,
        uniforms: { uSpots: { value: RELICS.map((r) => new Vector3(r.at[0], r.at[2], r.size * 0.62)) }, uTime: { value: 0 } },
        vertexShader: "varying vec3 vAt; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vAt = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }",
        fragmentShader: /* glsl */ `
          varying vec3 vAt;
          uniform vec3 uSpots[3];
          ${WHITE}
          void main() {
            vec3 ray = vAt - cameraPosition;
            float far = length(ray);
            vec3 d = ray / far;
            float shade = 0.0;
            for (int i = 0; i < 3; i++) { vec2 o = (vAt.xz - uSpots[i].xy) / uSpots[i].z; shade += exp(-dot(o, o) * 0.9) * 0.62; }
            float clear = 0.1 + 0.42 * pow(1.0 - abs(d.y), 4.0);
            gl_FragColor = vec4(white(d) * (1.0 - shade * exp(-far * 0.03)), mix(1.0 - clear, 1.0, smoothstep(8.0, 40.0, far)));
          }`,
      }),
    [],
  );

  // Everything else that was ever taken, going back as far as the white lets you see.
  const field = useMemo(() => {
    let s = 5;
    const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    const path = Array.from({ length: 60 }, (_, i) => way(0.1 + (i / 59) * 0.9, []).slice(0, 6));
    const all: Vector4[] = [];
    const room = (p: Vector3, size: number) =>
      // Keep the camera's road, what it looks at, and the space around the void clear.
      path.every((q) => Math.hypot(p.x - q[0], p.y - q[1], p.z - q[2]) > 2.2 + size * 0.6 && Math.hypot(p.x - (q[0] + q[3]) / 2, p.y - q[1], p.z - (q[2] + q[5]) / 2) > 1.4 + size * 0.6) &&
      RELICS.every((q) => Math.hypot(p.x - q.at[0], p.y - q.at[1], p.z - q.at[2]) > 1.9 + size * 0.5) &&
      Math.hypot(p.x, p.y - 2.5, p.z + 22) > 2.6 + size * 0.5 &&
      // The last shot holds still for a long time, so nothing looms in it
      // or drifts behind the void and the words.
      !(p.z < -13 && p.z > -19.5 - size) &&
      !(p.z < -19 && Math.abs(p.x) - size * 0.7 < (-14.8 - p.z) * 0.33 && p.y - size * 0.7 < 2.1 + (-14.8 - p.z) * 0.24) &&
      all.every((q) => Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z) > (size + q.w) * 0.62);
    const scatter = (n: number, big: () => number, stands: boolean) =>
      Array.from({ length: n }, (_, i) => {
        const size = big();
        const p = new Vector3();
        // The first two of each stay close enough to be recognised. The rest fade into the distance.
        const near = i < 2;
        for (let t = 0; t < 400; t++) {
          p.set((r() - 0.5) * (near ? 19 : 38), size * 0.5 + 0.25 + r() ** 1.5 * (near ? 5 : 10), near ? 3 - r() * 32 : -4 - r() * 44);
          if (room(p, size)) break;
        }
        all.push(new Vector4(p.x, p.y, p.z, size));
        const tip = stands ? 0.3 : 1.3;
        return { p, size, seed: r() * 90, x: (r() - 0.5) * tip, z: (r() - 0.5) * tip, turn: (r() - 0.5) * 0.22 };
      });
    const things = THINGS.map((t) => scatter(COPIES, () => t.size * (0.85 + r() ** 2 * 0.75), !!t.stands));
    const crumbs = Array.from({ length: 4 }, () => scatter(14, () => 0.12 + r() ** 2 * 0.4, false));
    return [...things, ...crumbs];
  }, []);

  const word = useMemo(() => {
    const g = new BufferGeometry();
    g.setAttribute("position", new BufferAttribute(new Float32Array(MOST * 3), 3).setUsage(DynamicDrawUsage));
    g.setDrawRange(0, 0);
    const mat = new ShaderMaterial({
      transparent: true, depthWrite: false, depthTest: false,
      uniforms: { uT: { value: 99 }, uUnit: { value: 0.01 }, uDeep: { value: 7 }, uMouth: { value: MOUTH }, uDot: { value: 2 }, uInk: { value: new Color("#0c0a08") }, uGo: { value: 1 } },
      vertexShader: /* glsl */ `
        // x and y in pixels from the middle of the screen, z random
        uniform float uT, uUnit, uDeep, uDot;
        uniform vec3 uMouth;
        varying float vA;
        void main() {
          vec3 mouth = (viewMatrix * vec4(uMouth, 1.0)).xyz;
          vec2 from = position.xy * uUnit * (-mouth.z / uDeep);
          float a = clamp((uT - 0.1 - position.z * 0.75 - (from.x * 0.14 + 0.3) * 0.7) / 1.9, 0.0, 1.0);
          float e = a * a * (3.0 - 2.0 * a);
          vec2 arm = from - mouth.xy;
          arm += vec2(sin(position.z * 91.0 + a * 4.0), cos(position.z * 57.0 + a * 3.0)) * 0.5 * sin(a * 3.14159);
          float turn = e * e * (4.2 + position.z * 2.2);
          arm = mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * arm * (1.0 - pow(e, 1.6));
          vA = 1.0 - smoothstep(0.94, 1.0, a);
          gl_Position = projectionMatrix * vec4(mouth.xy + arm, mouth.z, 1.0);
          gl_PointSize = uDot * mix(1.0, 1.5, sin(a * 3.14159));
        }`,
      fragmentShader: "uniform vec3 uInk; varying float vA; void main() { float r = length(gl_PointCoord - 0.5); gl_FragColor = vec4(uInk, vA * smoothstep(0.6, 0.45, r)); }",
    });
    return { g, mat };
  }, []);

  useEffect(() => {
    const dust = new Points(word.g, word.mat);
    dust.frustumCulled = false;
    overlay.word = new Scene().add(dust);
    return () => void (overlay.word = null);
  }, [word]);

  useEffect(() => {
    feed.clock = word.mat.uniforms.uT;
    feed.give = (text, box, font) => {
      const c = document.createElement("canvas");
      const fine = 2;
      c.width = Math.max(1, Math.round(box.width * fine));
      c.height = Math.max(1, Math.round(box.height * fine));
      const x = c.getContext("2d", { willReadFrequently: true });
      if (!x) return;
      x.scale(fine, fine);
      x.font = font;
      x.textAlign = "center";
      x.textBaseline = "middle";
      x.fillText(text, box.width / 2, box.height / 2, box.width);
      const ink = x.getImageData(0, 0, c.width, c.height).data;
      const found: number[] = [];
      for (let j = 0; j < c.height; j += 2) for (let i = 0; i < c.width; i += 2) if (ink[(j * c.width + i) * 4 + 3] > 110) found.push(i / fine, j / fine);
      const skip = Math.max(1, found.length / 2 / MOST);
      const p = word.g.attributes.position as BufferAttribute;
      let n = 0;
      for (let i = 0; i < found.length / 2 && n < MOST; i += skip, n++) {
        const q = Math.floor(i) * 2;
        p.setXYZ(n, box.left + found[q] - size.width / 2, size.height / 2 - box.top - found[q + 1], Math.random());
      }
      p.needsUpdate = true;
      word.g.setDrawRange(0, n);
      word.mat.uniforms.uDot.value = 2 * gl.getPixelRatio() * Math.sqrt(skip);
      word.mat.uniforms.uT.value = 0;
      film.fed++;
    };
    return () => void (feed.give = null);
  }, [gl, size, word]);

  // Pieces can be taken by the edge and spun.
  useEffect(() => {
    const el = gl.domElement;
    const h = hand.current;
    const down = (e: PointerEvent) => {
      if (inReach() < 0) return;
      Object.assign(h, { on: true, x: e.clientX, y: e.clientY });
      el.style.cursor = "grabbing";
    };
    const move = (e: PointerEvent) => {
      const i = inReach();
      if (film.v > 0) el.style.cursor = h.on ? "grabbing" : i >= 0 ? "grab" : "";
      if (!h.on || i < 0) return;
      h.spin[i][1] += (e.clientX - h.x) * 0.018;
      if (e.pointerType === "mouse") h.spin[i][0] += (e.clientY - h.y) * 0.012;
      h.x = e.clientX;
      h.y = e.clientY;
    };
    const up = () => (h.on = false);
    el.addEventListener("pointerdown", down);
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
    return () => {
      el.removeEventListener("pointerdown", down);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
    };
  }, [gl]);

  const t = useMemo(() => ({ m: new Matrix4(), q: new Quaternion(), e: new Euler(), s: new Vector3(), p: new Vector3() }), []);
  useFrame(({ clock, camera }, rawDt) => {
    if (!root.current) return;
    const inside = film.v > DIVE;
    root.current.visible = inside;
    if (!inside) return;
    const dt = Math.min(rawDt, 0.05);
    const time = clock.elapsedTime;
    const u = word.mat.uniforms;
    u.uT.value += dt;
    if (camera instanceof PerspectiveCamera) {
      u.uDeep.value = 1;
      u.uUnit.value = (2 * Math.tan((camera.fov * Math.PI) / 360)) / size.height;
    }
    // The void swells as it swallows, and stays a little larger for every word.
    const gulp = smooth(1.0, 2.0, u.uT.value) * (1 - smooth(2.4, 3.6, u.uT.value));
    film.gulp = gulp;
    nothing.at.copy(MOUTH);
    nothing.radius = 0.92 + 0.14 * gulp + Math.min(0.35, film.fed * 0.03) + Math.sin(time * 0.7) * 0.008;

    const h = hand.current;
    RELICS.forEach((r, i) => {
      const [sx, sy] = h.spin[i];
      h.turn[i][0] += sx * dt * 3;
      h.turn[i][1] += sy * 3 * dt;
      if (!h.on) {
        // Comes back to its best side once its spin has worn off, by the shorter way round.
        const want = r.turn + (r.follows ? film.pointer.x * 0.55 : Math.sin(time * 0.35 + i) * 0.3);
        const off = ((((h.turn[i][1] - want + Math.PI) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)) - Math.PI;
        const back = (1 - Math.exp(-dt * (r.follows ? 5 : 1.2))) * (1 - smooth(0.1, 0.8, Math.abs(sy)));
        h.turn[i][1] -= off * back;
        if (r.follows) h.turn[i][0] += (-film.pointer.y * 0.4 - h.turn[i][0]) * back;
      }
      h.spin[i][0] = sx * Math.exp(-dt * 2.4);
      h.spin[i][1] = sy * Math.exp(-dt * 1.8);
      // Tips back upright by itself.
      if (!r.follows) h.turn[i][0] *= Math.exp(-dt * 0.6);
      const y = r.at[1] + Math.sin(time * 0.5 + i * 2) * 0.07;
      const g = held.current[i];
      const f = mirrored.current[i];
      g?.position.setY(y);
      g?.rotation.set(h.turn[i][0], h.turn[i][1], Math.sin(time * 0.3 + i) * 0.05, "XYZ");
      // The same piece, upside down under the floor.
      if (f) f.rotation.copy(g!.rotation);
      f?.position.setY(y);
    });
    field.forEach((list, n) => {
      const mesh = things.current[n];
      if (!mesh) return;
      list.forEach((o, i) => {
        t.p.copy(o.p);
        t.p.y += Math.sin(time * 0.25 + o.seed) * 0.2;
        t.e.set(o.x + Math.sin(time * 0.2 + o.seed) * 0.06, o.seed + time * o.turn, o.z + Math.cos(time * 0.17 + o.seed) * 0.06);
        mesh.setMatrixAt(i, t.m.compose(t.p, t.q.setFromEuler(t.e), t.s.setScalar(o.size)));
      });
      mesh.instanceMatrix.needsUpdate = true;
    });
  }, -14);

  return (
    <group ref={root} name="vault" position={VAULT}>
      <mesh material={sky} frustumCulled={false} renderOrder={-5}>
        <sphereGeometry args={[1, 24, 16]} />
      </mesh>
      {RELICS.map((r, i) => (
        <group key={i} ref={(x) => void (held.current[i] = x)} position={r.at} scale={r.size}>
          {r.parts.map(([name, look]) => (
            <mesh key={name} geometry={mesh(name)} material={m.real[look]} />
          ))}
        </group>
      ))}
      <group scale-y={-1}>
        {RELICS.map((r, i) => (
          <group key={i} ref={(x) => void (mirrored.current[i] = x)} position={r.at} scale={r.size}>
            {r.parts.map(([name, look]) => (
              <mesh key={name} geometry={mesh(name)} material={m.below[look]} />
            ))}
          </group>
        ))}
      </group>
      <mesh material={floor} rotation-x={-Math.PI / 2} renderOrder={1}>
        <planeGeometry args={[400, 400]} />
      </mesh>
      {field.map((list, n) => {
        const t = THINGS[n];
        return (
          <instancedMesh
            key={n} ref={(x) => void (things.current[n] = x)} frustumCulled={false}
            args={[t ? assets.artifacts[t.part] : assets.machine[`stone${n - THINGS.length}`], m.real[t?.look ?? "stone"], list.length]}
          />
        );
      })}
    </group>
  );
}
