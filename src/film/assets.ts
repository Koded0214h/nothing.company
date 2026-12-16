import {
  BufferAttribute, BufferGeometry, DataTexture, LinearFilter, RGBFormat, RepeatWrapping, SRGBColorSpace, Texture, TextureLoader, UnsignedInt5999Type,
} from "three";
import { ATLAS } from "./room.ts";

const base = "/film/";

async function bytes(name: string) {
  const r = await fetch(base + name);
  if (!r.ok) throw new Error(`${name}: ${r.status}`);
  return r.arrayBuffer();
}

async function image(name: string, { color = false, repeat = true } = {}) {
  const t = await new TextureLoader().loadAsync(`${base}${name}.webp`);
  if (color) t.colorSpace = SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = RepeatWrapping;
  t.anisotropy = 12;
  return t;
}

async function light() {
  const data = new Uint32Array(await bytes("light.bin"));
  const t = new DataTexture(data, ATLAS, data.length / ATLAS, RGBFormat, UnsignedInt5999Type);
  t.internalFormat = "RGB9_E5";
  t.minFilter = t.magFilter = LinearFilter;
  t.generateMipmaps = false;
  t.channel = 1;
  t.needsUpdate = true;
  return t;
}

const PARTS = ["coat", "head", "hair", "leg", "shoe"] as const;
export type FigureParts = Record<(typeof PARTS)[number], BufferGeometry>;

async function figure() {
  const buffer = await bytes("figure.bin");
  const counts = new Uint32Array(buffer, 0, PARTS.length * 2);
  let at = PARTS.length * 8;
  const take = (size: number) => {
    const start = at;
    at += Math.ceil(size / 4) * 4;
    return start;
  };
  return Object.fromEntries(
    PARTS.map((name, i) => {
      const points = counts[i * 2];
      const raw = new Int16Array(buffer, take(points * 6), points * 3);
      const normals = new Int8Array(buffer, take(points * 4), points * 4);
      const index = new Uint32Array(buffer, take(counts[i * 2 + 1] * 4), counts[i * 2 + 1]);
      const g = new BufferGeometry();
      g.setAttribute("position", new BufferAttribute(Float32Array.from(raw, (v) => v / 10000), 3));
      g.setAttribute("normal", new BufferAttribute(Float32Array.from({ length: points * 3 }, (_, k) => normals[Math.floor(k / 3) * 4 + (k % 3)] / 127), 3));
      g.setIndex(new BufferAttribute(index, 1));
      return [name, g];
    }),
  ) as FigureParts;
}

export type Assets = {
  light: DataTexture;
  figure: FigureParts;
  wallColor: Texture;
  wallDetail: Texture;
  floorColor: Texture;
  floorDetail: Texture;
  metal: Texture;
  sky: Texture;
};

export async function load(onProgress: (part: number) => void): Promise<Assets> {
  const jobs = {
    light: light(),
    figure: figure(),
    wallColor: image("wall-color", { color: true }),
    wallDetail: image("wall-detail"),
    floorColor: image("floor-color", { color: true }),
    floorDetail: image("floor-detail"),
    metal: image("metal-rough"),
    sky: image("sky", { repeat: false }),
  };
  const all = Object.entries(jobs);
  let done = 0;
  const loaded = await Promise.all(
    all.map(async ([name, job]) => {
      const value = await job;
      onProgress(++done / all.length);
      return [name, value] as const;
    }),
  );
  return Object.fromEntries(loaded) as unknown as Assets;
}
