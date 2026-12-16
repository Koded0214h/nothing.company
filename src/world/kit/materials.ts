import { Color, DataTexture, LinearFilter, LinearMipmapLinearFilter, MeshStandardMaterial, RedFormat, RepeatWrapping, Vector3 } from "three";

export const PALETTE = {
  bone: "#eadcc6",
  paving: "#ead8bf",
  sand: "#d9b98c",
  rose: "#e08a86",
  terracotta: "#c2664a",
  ochre: "#d99a35",
  lilac: "#8f7ba6",
  plaster: "#e9dfd0",
  blush: "#dba493",
  ink: "#272b52",
  ultramarine: "#3a4da3",
  walnut: "#6b4331",
  leaf: "#3f6a4a",
  trunk: "#5b4236",
  pool: "#2c6f78",
  slate: "#57586e",
  brass: "#b98a3e",
} as const;
export type Paint = keyof typeof PALETTE;

/** Rooms. Sky light is tinted inside them, standing in for bounced light, and their corners are shaded. */
const ROOMS: { min: [number, number, number]; max: [number, number, number]; light: [number, number, number] }[] = [];
export function defineRooms(rooms: typeof ROOMS) {
  ROOMS.splice(0, ROOMS.length, ...rooms);
}
const MAX_ROOMS = 4;

let noise: DataTexture | null = null;
/** Small tiling value noise, generated once. Gives flat colour the unevenness of real plaster. */
function noiseTexture() {
  if (noise) return noise;
  const n = 256;
  const data = new Uint8Array(n * n);
  let seed = 7;
  const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const sum = new Float32Array(n * n);
  let total = 0;
  for (let cells = 4, amp = 1; cells <= 128; cells *= 2, amp *= 0.62) {
    const grid = Float32Array.from({ length: cells * cells }, rand);
    total += amp;
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++) {
        const gx = (x / n) * cells;
        const gy = (y / n) * cells;
        const ix = Math.floor(gx);
        const iy = Math.floor(gy);
        const s = (v: number) => v * v * (3 - 2 * v);
        const fx = s(gx - ix);
        const fy = s(gy - iy);
        const at = (a: number, b: number) => grid[(b % cells) * cells + (a % cells)];
        const top = at(ix, iy) * (1 - fx) + at(ix + 1, iy) * fx;
        const low = at(ix, iy + 1) * (1 - fx) + at(ix + 1, iy + 1) * fx;
        sum[y * n + x] += (top * (1 - fy) + low * fy) * amp;
      }
  }
  for (let i = 0; i < data.length; i++) data[i] = (sum[i] / total) * 255;
  noise = new DataTexture(data, n, n, RedFormat);
  noise.wrapS = noise.wrapT = RepeatWrapping;
  noise.magFilter = LinearFilter;
  noise.minFilter = LinearMipmapLinearFilter;
  noise.generateMipmaps = true;
  noise.anisotropy = 8;
  noise.needsUpdate = true;
  return noise;
}

type Options = { grain?: number; rough?: number; metal?: number; tile?: number };

/** Painted plaster: world-space grain, optional paving joints and cheap contact shading. */
export function paint(color: string, { grain = 0.2, rough = 0.92, metal = 0, tile = 0 }: Options = {}) {
  const material = new MeshStandardMaterial({ color: new Color(color), roughness: rough, metalness: metal });
  material.onBeforeCompile = (shader) => {
    const pad = <T,>(list: T[], empty: T) => Array.from({ length: MAX_ROOMS }, (_, i) => list[i] ?? empty);
    const off = new Vector3(1e6, 1e6, 1e6);
    Object.assign(shader.uniforms, {
      uNoise: { value: noiseTexture() },
      uGrain: { value: grain },
      uTile: { value: tile },
      uRoomMin: { value: pad(ROOMS.map((r) => new Vector3(...r.min)), off) },
      uRoomMax: { value: pad(ROOMS.map((r) => new Vector3(...r.max)), off) },
      uRoomLight: { value: pad(ROOMS.map((r) => new Vector3(...r.light)), new Vector3(1, 1, 1)) },
    });
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vAt;\nvarying vec3 vOut;")
      .replace(
        "#include <project_vertex>",
        `#include <project_vertex>
        vec4 kitAt = vec4(transformed, 1.0);
        vec3 kitOut = objectNormal;
        #ifdef USE_INSTANCING
          kitAt = instanceMatrix * kitAt;
          kitOut = mat3(instanceMatrix) * kitOut;
        #endif
        vAt = (modelMatrix * kitAt).xyz;
        vOut = mat3(modelMatrix) * kitOut;`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
        varying vec3 vAt;
        varying vec3 vOut;
        uniform sampler2D uNoise;
        uniform float uGrain;
        uniform float uTile;
        uniform vec3 uRoomMin[${MAX_ROOMS}];
        uniform vec3 uRoomMax[${MAX_ROOMS}];
        uniform vec3 uRoomLight[${MAX_ROOMS}];`,
      )
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
        vec3 kitN = normalize(vOut);
        vec3 kitA = abs(kitN);
        vec2 kitUv = kitA.y > 0.6 ? vAt.xz : (kitA.x > kitA.z ? vAt.zy : vAt.xy);
        float kitSoft = texture2D(uNoise, kitUv * 0.045).r - 0.5;
        float kitFine = texture2D(uNoise, kitUv * 0.6).r - 0.5;
        diffuseColor.rgb *= 1.0 + kitSoft * uGrain * 1.5 + kitFine * uGrain * 0.7;
        if (uTile > 0.0 && kitN.y > 0.6) {
          vec2 cell = vAt.xz / uTile;
          vec2 edge = abs(fract(cell) - 0.5);
          float gap = (0.5 - max(edge.x, edge.y)) * uTile;
          float blur = length(fwidth(vAt.xz)) + 0.004;
          float joint = (1.0 - smoothstep(0.012, 0.012 + blur, gap)) * clamp(0.05 / blur, 0.0, 1.0);
          float odd = fract(sin(dot(floor(cell), vec2(12.99, 78.23))) * 43758.55);
          diffuseColor.rgb *= (0.955 + odd * 0.09) * (1.0 - joint * 0.3);
        }`,
      )
      .replace(
        "#include <aomap_fragment>",
        `#include <aomap_fragment>
        vec3 kitSky = vec3(1.0);
        float kitShade = kitA.y < 0.6 ? mix(0.72, 1.0, smoothstep(0.0, 1.3, vAt.y)) : 1.0;
        for (int i = 0; i < ${MAX_ROOMS}; i++) {
          vec3 a = vAt - uRoomMin[i];
          vec3 b = uRoomMax[i] - vAt;
          vec3 d = min(a, b);
          if (min(d.x, min(d.y, d.z)) > -0.03) {
            // The smallest distance is the surface itself; the next one is the nearest corner.
            float lo = min(d.x, min(d.y, d.z));
            float hi = max(d.x, max(d.y, d.z));
            float corner = d.x + d.y + d.z - lo - hi;
            kitSky = uRoomLight[i];
            kitShade = mix(0.66, 1.0, smoothstep(0.0, 1.8, corner));
          }
        }
        reflectedLight.indirectDiffuse *= kitSky * kitShade;
        reflectedLight.indirectSpecular *= kitSky * kitShade;
        reflectedLight.directDiffuse *= mix(1.0, kitShade, 0.35);`,
      );
  };
  material.customProgramCacheKey = () => "nothing-paint";
  return material;
}

const cache = new Map<string, MeshStandardMaterial>();
const SPECIAL: Partial<Record<Paint, Options>> = {
  paving: { tile: 2, grain: 0.14, rough: 0.85 },
  sand: { grain: 0.3 },
  walnut: { grain: 0.35, rough: 0.6 },
  brass: { metal: 0.85, rough: 0.38, grain: 0.1 },
  ink: { rough: 0.6, grain: 0.12 },
};
export function mat(name: Paint) {
  let m = cache.get(name);
  if (!m) cache.set(name, (m = paint(PALETTE[name], SPECIAL[name])));
  return m;
}
