import { smooth } from "./path";
import { DIVE, extracted, film } from "./state";

/** Room tone made from filtered noise. The machine takes it away with everything else. */
let stop: (() => void) | null = null;

export function setSound(on: boolean) {
  stop?.();
  stop = null;
  if (!on) return;
  const ctx = new AudioContext();
  const master = ctx.createGain();
  master.gain.value = 0;
  master.connect(ctx.destination);
  const noise = ctx.createBuffer(2, ctx.sampleRate * 6, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = noise.getChannelData(c);
    let last = 0;
    for (let i = 0; i < d.length; i++) d[i] = (last = last * 0.985 + (Math.random() * 2 - 1) * 0.12);
    // Cross-fade the ends so the loop has no click.
    const n = ctx.sampleRate / 2;
    for (let i = 0; i < n; i++) d[i] = d[i] * (i / n) + d[d.length - n + i] * (1 - i / n);
  }
  const layer = (freq: number, q: number, gain: number) => {
    const s = ctx.createBufferSource();
    s.buffer = noise;
    s.loop = true;
    s.loopEnd = 5.5;
    const f = ctx.createBiquadFilter();
    f.type = "bandpass";
    f.frequency.value = freq;
    f.Q.value = q;
    const g = ctx.createGain();
    g.gain.value = gain;
    s.connect(f).connect(g).connect(master);
    s.start();
    return g;
  };
  layer(90, 0.6, 0.9);
  layer(420, 0.8, 0.16);
  const ring = layer(62, 9, 0);
  const steel = layer(1180, 14, 0);
  const timer = setInterval(() => {
    const t = ctx.currentTime;
    const spin = Math.min(1, Math.abs(film.spin) / 2.5);
    const left = film.p < 0.8 ? 1 - smooth(0.66, 1, extracted()) : smooth(0.86, 0.93, film.p) + (1 - smooth(0.66, 1, extracted()));
    // Inside the void there is no sound at all, until it eats.
    const inside = smooth(0.02, DIVE, film.v);
    master.gain.setTargetAtTime(0.5 * Math.min(1, left * (1 - inside) + film.gulp), t, 0.25);
    ring.gain.setTargetAtTime(Math.max(spin, film.gulp) * 5, t, 0.2);
    steel.gain.setTargetAtTime(spin * 0.35, t, 0.2);
  }, 80);
  stop = () => {
    clearInterval(timer);
    master.gain.setTargetAtTime(0, ctx.currentTime, 0.1);
    setTimeout(() => void ctx.close(), 500);
  };
}
