"use client";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { Component, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Group, PCFShadowMap, PerspectiveCamera, Vector3, type Texture } from "three";
import { AutoQuality, type Tier } from "@/engine/quality/quality";
import { load, type Assets } from "./assets";
import { Hall, NO_MIRROR } from "./Hall";
import { MACHINE } from "./room.ts";
import { Lens, lens } from "./Lens";
import { Machine, RING } from "./Machine";
import { shoot, smooth, type Shot } from "./path";
import { ending, lines, stages } from "./script";
import { setSound } from "./sound";
import { film, handsOn, useFilm } from "./state";
import { Visitor } from "./Visitor";

const TIER: Record<Tier, { dpr: number; mirror: number; shadow: number; samples: number; focus: boolean }> = {
  low: { dpr: 0.8, mirror: 512, shadow: 1024, samples: 0, focus: false },
  medium: { dpr: 1, mirror: 768, shadow: 2048, samples: 4, focus: true },
  high: { dpr: 1.5, mirror: 1024, shadow: 4096, samples: 4, focus: true },
};

/** With reduced motion the film is a series of stills. */
const STILLS = [0, 0.15, 0.28, 0.44, 0.66, 0.83, 1];
const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

function Direction() {
  const shot = useMemo<Shot>(() => ({ position: new Vector3(), target: new Vector3(), fov: 40, focus: 8 }), []);
  const s = useRef({ third: 1, x: 0, y: 0 });
  const right = useMemo(() => new Vector3(), []);
  useFrame(({ camera, size }, rawDt) => {
    if (!(camera instanceof PerspectiveCamera)) return;
    const dt = Math.min(rawDt, 0.05);
    const still = calm();
    const p = still ? STILLS.reduce((a, b) => (Math.abs(b - film.p) < Math.abs(a - film.p) ? b : a)) : film.p;
    const q = s.current;
    const goal = useFilm.getState().view === "third" ? 1 : 0;
    q.third += (goal - q.third) * (still ? 1 : 1 - Math.exp(-dt * 4.5));
    q.x += ((still ? 0 : film.pointer.x) - q.x) * (1 - Math.exp(-dt * 2.5));
    q.y += ((still ? 0 : film.pointer.y) - q.y) * (1 - Math.exp(-dt * 2.5));
    shoot(p, smooth(0, 1, q.third), shot);
    camera.position.copy(shot.position);
    camera.up.set(0, 1, 0);
    // Looking around: wide in the open hall, barely there up close.
    const reach = (1 - smooth(0.46, 0.58, p) * 0.86) * shot.position.distanceTo(shot.target) * 0.16;
    right.copy(shot.target).sub(shot.position).cross(camera.up).normalize();
    shot.target.addScaledVector(right, q.x * reach);
    shot.target.y += q.y * reach * 0.7;
    if (process.env.NODE_ENV !== "production" && film.inspect) {
      camera.position.set(...film.inspect[0]);
      shot.target.set(...film.inspect[1]);
    }
    camera.lookAt(shot.target);
    // Narrow screens need a wider lens to keep the machine in frame.
    const fov = shot.fov * (size.width < size.height ? 1.55 : size.width / size.height < 1.5 ? 1.12 : 1);
    if (Math.abs(camera.fov - fov) > 0.01) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }
    camera.updateMatrixWorld();
    lens.focus = Math.max(1.2, shot.focus);
    lens.aperture = 0.0075 + smooth(0.45, 0.6, p) * 0.006 - smooth(0.86, 0.95, p) * 0.008;

    // The last title reads over a darker hall.
    if (useFilm.getState().ready) lens.fade = 1 - smooth(0.92, 0.97, p) * 0.62;
    const line = lines.findIndex((l) => film.p >= l.from && film.p < l.to);
    const switchable = film.p < 0.5;
    const ui = useFilm.getState();
    if (ui.line !== line || ui.switchable !== switchable) useFilm.setState({ line, switchable });
  }, -20);
  return null;
}

/** Turning the ring by hand: drag around it, or hold E. */
function Hands() {
  const { gl, camera, size } = useThree();
  useEffect(() => {
    const el = gl.domElement;
    const c = new Vector3();
    const edge = new Vector3();
    let last: number | null = null;
    let then = 0;
    const place = (e: PointerEvent) => {
      const px = (v: Vector3) => [(v.x * 0.5 + 0.5) * size.width, (0.5 - v.y * 0.5) * size.height];
      c.set(...MACHINE).project(camera);
      edge.set(MACHINE[0], MACHINE[1] + RING, MACHINE[2]).project(camera);
      const [x, y] = px(c);
      const radius = Math.abs(px(edge)[1] - y);
      const r = Math.hypot(e.clientX - x, e.clientY - y);
      return { angle: Math.atan2(e.clientY - y, e.clientX - x), on: r > radius * 0.3 && r < radius * 1.35 };
    };
    const down = (e: PointerEvent) => {
      const at = place(e);
      if (!handsOn() || !at.on) return;
      last = at.angle;
      then = performance.now();
      el.setPointerCapture(e.pointerId);
    };
    const move = (e: PointerEvent) => {
      film.pointer.x = (e.clientX / size.width) * 2 - 1;
      film.pointer.y = 1 - (e.clientY / size.height) * 2;
      const at = place(e);
      el.style.cursor = last !== null ? "grabbing" : handsOn() && at.on ? "grab" : "";
      if (last === null) return;
      let d = at.angle - last;
      if (d > Math.PI) d -= Math.PI * 2;
      if (d < -Math.PI) d += Math.PI * 2;
      last = at.angle;
      const now = performance.now();
      film.spin += (Math.max(-5, Math.min(5, d / Math.max(0.008, (now - then) / 1000))) - film.spin) * 0.35;
      then = now;
    };
    const up = () => (last = null);
    const touch = (e: TouchEvent) => {
      if (last !== null) e.preventDefault();
    };
    el.addEventListener("pointerdown", down);
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
    el.addEventListener("touchmove", touch, { passive: false });
    return () => {
      el.removeEventListener("pointerdown", down);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      el.removeEventListener("touchmove", touch);
    };
  }, [gl, camera, size]);
  return null;
}

function Set({ assets }: { assets: Assets }) {
  const [tier, setTier] = useState<Tier>("medium");
  const [env, setEnv] = useState<Texture | null>(null);
  const visitor = useRef<Group>(null);
  const { camera, setDpr } = useThree();
  const frames = useRef(0);
  const t = TIER[tier];
  useEffect(() => setDpr(Math.min(window.devicePixelRatio, t.dpr)), [setDpr, t.dpr]);
  useEffect(() => camera.layers.enable(NO_MIRROR), [camera]);
  useFrame(() => {
    if (++frames.current === 8) {
      lens.fade = 1;
      useFilm.setState({ ready: true });
    }
  });
  const ready = useFilm((s) => s.ready);
  return (
    <>
      <Direction />
      <Hands />
      <Hall assets={assets} mirrorSize={t.mirror} shadow={t.shadow} />
      <Machine assets={assets} hide={visitor} onCaptured={setEnv} />
      <Visitor assets={assets} env={env} root={visitor} />
      <Lens samples={t.samples} depthOfField={t.focus} exposure={1.55} />
      {ready && <AutoQuality tier={tier} onChange={setTier} />}
      <Debug />
    </>
  );
}

function Debug() {
  const gl = useThree((s) => s.gl);
  useEffect(() => {
    if (process.env.NODE_ENV !== "production") Object.assign(window, { __film: { film, lens, ui: useFilm, gl } });
  }, [gl]);
  return null;
}

class Guard extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError = () => ({ failed: true });
  render() {
    return this.state.failed ? <Transcript /> : this.props.children;
  }
}

/** The film in words, for browsers that cannot draw it. */
function Transcript() {
  return (
    <main className="transcript">
      <h1>NOTHING™</h1>
      {lines.map((l) => (
        <p key={l.text}>
          {l.text} {l.small}
        </p>
      ))}
      <p>This page is a film you scroll through, and this browser couldn’t draw it. A current version of Chrome, Firefox or Safari should.</p>
    </main>
  );
}

const go = (p: number) => {
  const room = document.documentElement.scrollHeight - innerHeight;
  scrollTo({ top: p * room, behavior: calm() ? "auto" : "smooth" });
};

function Titles() {
  const { line, ready, loaded, view, sound, stage, hands, switchable } = useFilm();
  const [end, setEnd] = useState(false);
  useEffect(() => {
    const t = setInterval(() => setEnd(film.p > ending.from), 120);
    return () => clearInterval(t);
  }, []);
  return (
    <div className="titles">
      <header>
        <button className="name" onClick={() => go(0)}>
          NOTHING™
        </button>
        <nav aria-label="Viewing">
          <button data-off={!switchable} disabled={!switchable} onClick={() => useFilm.setState({ view: view === "third" ? "first" : "third" })}>
            {view === "third" ? "See through their eyes" : "Step back"}
          </button>
          <button
            aria-pressed={sound}
            onClick={() => {
              setSound(!sound);
              useFilm.setState({ sound: !sound });
            }}
          >
            {sound ? "Sound on" : "Sound off"}
          </button>
        </nav>
      </header>
      <div aria-live="polite">
        {lines.map((l, i) => (
          <p key={l.text} className="line" data-on={ready && line === i} aria-hidden={line !== i}>
            {l.text}
            {l.small && <small>{l.small}</small>}
          </p>
        ))}
        <div className="task" data-on={hands} aria-hidden={!hands}>
          <button
            tabIndex={hands ? 0 : -1}
            onPointerDown={() => (film.holding = true)}
            onPointerUp={() => (film.holding = false)}
            onPointerLeave={() => (film.holding = false)}
          >
            <kbd>E</kbd>
            {stage === 3 ? "Done" : "Hold, or turn the ring"}
          </button>
          <p>{stages[stage]}</p>
        </div>
      </div>
      <div className="end" data-on={end} aria-hidden={!end}>
        <h2>{ending.text}</h2>
        <p>{ending.small}</p>
        <button tabIndex={end ? 0 : -1} onClick={() => go(0)}>
          Go back to the beginning
        </button>
      </div>
      <p className="cue" data-on={ready && line === 0}>
        Scroll
      </p>
      {!ready && <p className="loading">Clearing a space {Math.round(loaded * 100)}%</p>}
    </div>
  );
}

export default function Film() {
  const [assets, setAssets] = useState<Assets | null>(null);
  const [failed, setFailed] = useState(false);
  const roll = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let live = true;
    load((loaded) => live && useFilm.setState({ loaded })).then((a) => live && setAssets(a), () => live && setFailed(true));
    return () => void (live = false);
  }, []);

  useEffect(() => {
    gsap.registerPlugin(ScrollTrigger);
    const tween = gsap.to(film, {
      p: 1,
      ease: "none",
      scrollTrigger: { trigger: roll.current, start: "top top", end: "bottom bottom", scrub: calm() ? true : 1.3 },
    });
    const key = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey) return;
      if (e.code === "KeyE") film.holding = e.type === "keydown" && handsOn();
      if (e.code === "KeyV" && e.type === "keydown" && !e.repeat && film.p < 0.5)
        useFilm.setState((s) => ({ view: s.view === "third" ? "first" : "third" }));
    };
    const release = () => (film.holding = false);
    window.addEventListener("keydown", key);
    window.addEventListener("keyup", key);
    window.addEventListener("blur", release);
    return () => {
      tween.scrollTrigger?.kill();
      tween.kill();
      window.removeEventListener("keydown", key);
      window.removeEventListener("keyup", key);
      window.removeEventListener("blur", release);
      setSound(false);
    };
  }, []);

  if (failed) return <Transcript />;
  return (
    <Guard>
      <div className="screen">
        {assets && (
          <Canvas shadows={{ type: PCFShadowMap }} camera={{ fov: 40, near: 0.1, far: 400 }} gl={{ antialias: false, powerPreference: "high-performance" }}>
            <Set assets={assets} />
          </Canvas>
        )}
      </div>
      <Titles />
      <div ref={roll} className="roll" />
    </Guard>
  );
}
