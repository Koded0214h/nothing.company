import {
  BufferAttribute, BufferGeometry, DataTexture, LinearFilter, RGBFormat, RepeatWrapping, SRGBColorSpace, Texture, UnsignedInt5999Type,
} from "three";
import { ATLAS } from "./room.ts";

export type Parts = Record<string, BufferGeometry>;
export type Assets = {
  light: DataTexture;
  traveller: Parts;
  colossi: Parts;
  relics: Parts;
  artifacts: Parts;
  machine: Parts;
  wallColor: Texture;
  wallDetail: Texture;
  floorColor: Texture;
  floorDetail: Texture;
  metal: Texture;
  sky: Texture;
};

/** File and rough size in KB, which only weighs the progress figure. */
const FILES: Record<keyof Assets, [file: string, size: number]> = {
  sky: ["sky.webp", 55],
  floorDetail: ["floor-detail.webp", 345],
  floorColor: ["floor-color.webp", 890],
  wallDetail: ["wall-detail.webp", 440],
  wallColor: ["wall-color.webp", 465],
  light: ["light.bin", 1310],
  colossi: ["colossi.bin", 390],
  metal: ["metal-rough.webp", 230],
  machine: ["machine.bin", 540],
  traveller: ["traveller.bin", 770],
  relics: ["relics.bin", 290],
  artifacts: ["artifacts.bin", 1140],
};
const TOTAL = Object.values(FILES).reduce((a, f) => a + f[1], 0);

function image({ color = false, repeat = true } = {}) {
  const t = new Texture();
  if (color) t.colorSpace = SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

/** One flat triangle. It has every attribute the real mesh will have, because three builds a different shader without them. */
function empty() {
  const g = new BufferGeometry();
  for (const name of ["position", "normal"]) g.setAttribute(name, new BufferAttribute(new Float32Array(9), 3));
  g.setAttribute("open", new BufferAttribute(new Float32Array(3), 1));
  return g.setIndex([0, 1, 2]);
}
/** Hands out an empty mesh for any name, which is filled in once its file arrives. */
const shelf = () => new Proxy({} as Parts, { get: (all, name: string) => (all[name] ??= empty()) });

/** Every asset as an empty shell. The whole scene can be built around these, and its shaders compiled, before a single file is here. */
export function shells(): Assets {
  const light = new DataTexture(null, ATLAS, 1, RGBFormat, UnsignedInt5999Type);
  light.internalFormat = "RGB9_E5";
  light.minFilter = light.magFilter = LinearFilter;
  light.generateMipmaps = false;
  light.channel = 1;
  return {
    light, traveller: shelf(), colossi: shelf(), relics: shelf(), artifacts: shelf(), machine: shelf(),
    wallColor: image({ color: true }), wallDetail: image(), floorColor: image({ color: true }), floorDetail: image(), metal: image(), sky: image({ repeat: false }),
  };
}

/** Named meshes written by tools/sculpt.ts and tools/blender/film.py. */
function unpack(buffer: ArrayBuffer, into: Parts) {
  const size = new DataView(buffer).getUint32(0, true);
  const parts: [string, number, number][] = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 4, size)));
  const even = (n: number) => Math.ceil(n / 4) * 4;
  let at = 4 + even(size);
  for (const [part, points, corners] of parts) {
    const raw = new Int16Array(buffer, at, points * 3);
    at += even(points * 6);
    const sides = new Int8Array(buffer, at, points * 4);
    at += points * 4;
    const index = new Uint16Array(buffer, at, corners);
    at += even(corners * 2);
    const normal = new Float32Array(points * 3);
    const open = new Float32Array(points);
    for (let i = 0; i < points; i++) {
      for (let c = 0; c < 3; c++) normal[i * 3 + c] = sides[i * 4 + c] / 127;
      open[i] = sides[i * 4 + 3] / 127;
    }
    const g = into[part];
    g.setAttribute("position", new BufferAttribute(Float32Array.from(raw, (v) => v / 10000), 3));
    g.setAttribute("normal", new BufferAttribute(normal, 3));
    // How open to the air each point is, 0 to 1.
    g.setAttribute("open", new BufferAttribute(open, 1));
    g.setIndex(new BufferAttribute(index, 1));
    g.computeBoundingSphere();
  }
}

async function bytes(file: string, onPart: (part: number) => void) {
  const r = await fetch(`/film/${file}`);
  if (!r.ok || !r.body) throw new Error(`${file}: ${r.status}`);
  const size = Number(r.headers.get("content-length")) || Infinity;
  const chunks: Uint8Array<ArrayBuffer>[] = [];
  let got = 0;
  const reader = r.body.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    got += value.length;
    onPart(Math.min(1, got / size));
  }
  onPart(1);
  return new Blob(chunks);
}

/** Zipped by the tools that write them, because the host leaves .bin files alone. */
async function unzip(blob: Blob) {
  const head = new DataView(await blob.slice(0, 2).arrayBuffer());
  return head.getUint16(0) === 0x1f8b ? new Response(blob.stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer() : blob.arrayBuffer();
}

/** Decoded away from the main thread where the browser can. */
async function picture(blob: Blob) {
  try {
    return await createImageBitmap(blob, { imageOrientation: "flipY", premultiplyAlpha: "none", colorSpaceConversion: "none" });
  } catch {
    // Falls through to an ordinary image.
  }
  const img = new Image();
  const url = URL.createObjectURL(blob);
  img.src = url;
  // Decoding here keeps it off the frame that first draws it.
  await img.decode();
  URL.revokeObjectURL(url);
  return img;
}

/** Downloads everything at once and fills the shells. `arrive` is called for each, in whatever order they land. */
export async function fill(assets: Assets, arrive: (name: keyof Assets) => void, progress: (part: number) => void) {
  const parts: Partial<Record<keyof Assets, number>> = {};
  await Promise.all(
    (Object.keys(FILES) as (keyof Assets)[]).map(async (name) => {
      const [file, size] = FILES[name];
      const blob = await bytes(file, (part) => {
        parts[name] = part * size;
        progress(Object.values(parts).reduce((a, b) => a + b, 0) / TOTAL);
      });
      const shell = assets[name];
      if (shell instanceof DataTexture) {
        const data = new Uint32Array(await unzip(blob));
        shell.image = { data, width: ATLAS, height: data.length / ATLAS };
        shell.needsUpdate = true;
      } else if (shell instanceof Texture) {
        shell.image = await picture(blob);
        // A bitmap was turned the right way up while decoding.
        shell.flipY = shell.image instanceof HTMLImageElement;
        shell.needsUpdate = true;
      } else unpack(await unzip(blob), shell);
      arrive(name);
    }),
  );
}
