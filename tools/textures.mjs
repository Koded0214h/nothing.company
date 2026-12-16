/**
 * Turns the Poly Haven scans (CC0) into web textures:
 *   node tools/textures.mjs <folder with the 4k downloads>
 * Needs: concrete_wall_007, concrete_floor_02, metal_plate_02 (Diffuse, nor_gl,
 * Rough, AO) as 4k JPG, and kloppenheim_06_puresky as sky.hdr.
 */
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";

const sharp = createRequire(createRequire(import.meta.url).resolve("next/package.json"))("sharp");
const from = process.argv[2];
if (!from) throw new Error("Pass the folder holding the downloads");
const out = (name) => new URL(`../public/film/${name}.webp`, import.meta.url).pathname;
const src = (name) => join(from, name + ".jpg");

async function surface(name, id, size, tone) {
  await tone(sharp(src(id + "_Diffuse")).resize(size)).webp({ quality: 82 }).toFile(out(name + "-color"));
  const gray = (map) => sharp(src(`${id}_${map}`)).resize(size).extractChannel(0).raw().toBuffer();
  const normal = await sharp(src(id + "_nor_gl")).resize(size).removeAlpha().raw().toBuffer();
  const [rough, ao] = await Promise.all([gray("Rough"), gray("AO")]);
  // One texture instead of three: normal x, normal y, and roughness with occlusion folded in.
  const packed = Buffer.alloc(size * size * 3);
  for (let i = 0; i < size * size; i++) {
    packed[i * 3] = normal[i * 3];
    packed[i * 3 + 1] = normal[i * 3 + 1];
    packed[i * 3 + 2] = Math.round(rough[i] * 0.5 + (ao[i] < 128 ? 0 : 127));
  }
  await sharp(packed, { raw: { width: size, height: size, channels: 3 } }).webp({ quality: 88 }).toFile(out(name + "-detail"));
}

const wall = (s) => s.modulate({ saturation: 0.55 });
const floor = (s) => s.modulate({ saturation: 0.4 }).linear(0.62, 34);
await surface("wall", "concrete_wall_007", 2048, wall);
await surface("floor", "concrete_floor_02", 2048, floor);
await sharp(src("metal_plate_02_Rough")).resize(1024).grayscale().webp({ quality: 80 }).toFile(out("metal-rough"));

// Sky: decode Radiance RLE, find the sun, and keep only the window the slot can see.
const hdr = readFileSync(join(from, "sky.hdr"));
let at = hdr.indexOf("\n\n") + 2;
const line = hdr.subarray(at, hdr.indexOf("\n", at)).toString();
at += line.length + 1;
const [, h, w] = /-Y (\d+) \+X (\d+)/.exec(line).map(Number);
const px = new Float32Array(w * h * 3);
const row = new Uint8Array(w * 4);
for (let y = 0; y < h; y++) {
  at += 4;
  for (let c = 0; c < 4; c++)
    for (let x = 0; x < w; ) {
      const n = hdr[at++];
      if (n > 128) row.fill(hdr[at++], c * w + x, c * w + (x += n - 128));
      else for (let i = 0; i < n; i++) row[c * w + x++] = hdr[at++];
    }
  for (let x = 0; x < w; x++) {
    const k = 2 ** (row[3 * w + x] - 136);
    for (let c = 0; c < 3; c++) px[(y * w + x) * 3 + c] = row[c * w + x] * k;
  }
}
let best = 0;
let sun = 0;
for (let i = 0; i < w * h; i++) {
  const l = px[i * 3] + px[i * 3 + 1] + px[i * 3 + 2];
  if (l > best) [best, sun] = [l, i];
}
const sx = sun % w;
console.log(`sky ${w}x${h}, sun at ${((sx / w) * 360).toFixed(0)} deg, ${(90 - (Math.floor(sun / w) / h) * 180).toFixed(1)} deg up, peak ${best.toFixed(0)}`);
const cw = Math.round((90 / 360) * w);
const ch = Math.round((45 / 180) * h);
const crop = Buffer.alloc(cw * ch * 3);
for (let y = 0; y < ch; y++)
  for (let x = 0; x < cw; x++)
    for (let c = 0; c < 3; c++) {
      const v = px[((h / 2 - ch + y) * w + ((sx - cw / 2 + x + w) % w)) * 3 + c];
      // Square root encoding, full scale at 4. The renderer reverses it.
      crop[(y * cw + x) * 3 + c] = Math.min(255, Math.sqrt(v / 4) * 255);
    }
await sharp(crop, { raw: { width: cw, height: ch, channels: 3 } }).webp({ quality: 90 }).toFile(out("sky"));
