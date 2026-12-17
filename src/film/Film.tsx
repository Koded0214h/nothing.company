"use client";
import { Canvas, advance, useFrame, useThree } from "@react-three/fiber";
import gsap from "gsap";
import { Component, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { AgXToneMapping, Group, HalfFloatType, InstancedMesh, Mesh, NoToneMapping, PCFShadowMap, PerspectiveCamera, PlaneGeometry, Points, Scene, Texture, Vector3, WebGLRenderTarget, type Material, type Object3D } from "three";
import { AutoQuality, type Tier } from "@/engine/quality/quality";
import { fill, shells, type Assets } from "./assets";
import { Draft } from "./Draft";
import { Hall, NO_MIRROR } from "./Hall";
import { MACHINE } from "./room.ts";
import { Lens, lens, overlay, warm as lensWarm } from "./Lens";
import { Machine, RING, blankReflections, type Reflections } from "./Machine";
import { shoot, smooth, walker, type Shot } from "./path";
import { eater, ending, lines, stages } from "./script";
import { Loading } from "./Loading";
import { calm, go, pace, startScroll } from "./scroll";
import { setSound } from "./sound";
import { DIVE, SPLIT, emptied, film, handsOn, nothing, opening, useFilm } from "./state";
import { Vault, feed, shootVault } from "./Vault";
import { Eater } from "./Eater";
import { Traveller } from "./Traveller";
import { Colossi, Rain, Rubble } from "./Wonders";

const TIER: Record<Tier, { dpr: number; mirror: number; shadow: number; samples: number; focus: boolean }> = {
  low: { dpr: 0.8, mirror: 512, shadow: 1024, samples: 0, focus: false },
  medium: { dpr: 1, mirror: 768, shadow: 2048, samples: 4, focus: true },
  high: { dpr: 1.5, mirror: 1024, shadow: 4096, samples: 4, focus: true },
};

/** With reduced motion the film is a series of stills. */
const STILLS = [0, 0.15, 0.28, 0.44, 0.66, 0.83, 1];
const VAULT_STILLS = [0.22, 0.4, 0.58, 0.75, 1];
const nearest = (list: number[], x: number) => list.reduce((a, b) => (Math.abs(b - x) < Math.abs(a - x) ? b : a));

function Direction() {
  const shot = useMemo<Shot>(() => ({ position: new Vector3(), target: new Vector3(), fov: 40, focus: 8 }), []);
  const s = useRef({ third: 1, x: 0, y: 0 });
  const right = useMemo(() => new Vector3(), []);
  const out = useMemo(() => new Vector3(), []);
  useFrame(({ camera, size, clock }, rawDt) => {
    if (!(camera instanceof PerspectiveCamera)) return;
    const dt = Math.min(rawDt, 0.05);
    const still = calm();
    film.p = Math.min(1, film.s / SPLIT);
    film.v = Math.max(0, (film.s - SPLIT) / (1 - SPLIT));
    film.pour = 1 - smooth(0.5, 0.9, emptied());
    film.rain += dt * film.pour;
    const p = still ? nearest(STILLS, film.p) : film.p;
    // Without motion there is no fall either: the vault is simply the next picture.
    const v = still ? (film.v > DIVE ? nearest(VAULT_STILLS, film.v) : 0) : film.v;
    const inside = v > DIVE;
    const tall = size.width < size.height;
    const q = s.current;
    const goal = useFilm.getState().view === "third" ? 1 : 0;
    q.third += (goal - q.third) * (still ? 1 : 1 - Math.exp(-dt * 4.5));
    q.x += ((still ? 0 : film.pointer.x) - q.x) * (1 - Math.exp(-dt * 2.5));
    q.y += ((still ? 0 : film.pointer.y) - q.y) * (1 - Math.exp(-dt * 2.5));
    shoot(p, smooth(0, 1, q.third), shot);
    if (inside) shootVault(v, tall, shot);
    else if (tall) {
      // On a tall screen, stand directly behind the traveller or they end up outside the frame.
      walker(p, right);
      const k = (1 - smooth(0.46, 0.58, p)) * 0.72;
      shot.position.x += (right.x + 0.25 - shot.position.x) * k;
      shot.target.x += (right.x + 0.3 - shot.target.x) * k;
      shot.target.x -= 0.85 * smooth(0.74, 0.82, p) * (1 - smooth(0.82, 0.9, p));
    }
    if (v > 0 && !inside) {
      // The fall.
      const k = (v / DIVE) ** 2.2;
      shot.position.lerp(nothing.at, k * 0.985);
      shot.target.lerp(nothing.at, smooth(0, 0.5, v / DIVE));
    }
    if (opening.fly < 1) {
      // From outside, where the whole hall fits in the picture, round to its open end and in.
      const f = opening.fly;
      const turn = (tall ? 0.3 - f * 0.2 : 0.74 - f * 0.5) + Math.sin(clock.elapsedTime * 0.13) * 0.14;
      const back = (tall ? 76 : 61) * (1 - f * 0.25);
      right.set(Math.sin(turn) * back, 25 - f * 6, -19 + Math.cos(turn) * back);
      out.set(0.6, 5.5, 24);
      right.lerp(out, f);
      out.lerp(shot.position, f);
      shot.position.copy(right.lerp(out, f));
      out.set(tall ? 0 : 1.5, tall ? 0 : 3.6, -16);
      shot.target.lerp(out, 1 - smooth(0, 0.9, f));
      shot.fov = 32 + (shot.fov - 32) * f;
    }
    camera.position.copy(shot.position);
    camera.up.set(0, 1, 0);
    // Looking around: wide in the open hall, barely there up close.
    const reach = (inside ? 0.3 : v > 0 ? 0 : 1 - smooth(0.46, 0.58, p) * 0.86) * shot.position.distanceTo(shot.target) * 0.16 * (0.35 + 0.65 * smooth(0.8, 1, opening.fly));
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
    // First person stands in the beam itself, where the air would otherwise be a white wall.
    lens.air = 1 - (1 - q.third) * (1 - smooth(0.46, 0.56, p)) * 0.94;
    if (tall) lens.air = Math.min(lens.air, 0.2 + 0.8 * smooth(0.46, 0.56, p));
    lens.iris = inside ? (still ? 1 : smooth(DIVE, 0.2, v)) : 1;
    lens.focus = Math.max(1.2, shot.focus);
    // The statues are worth seeing, so the hall stays nearly sharp until the machine is close.
    lens.aperture = 0.0022 + smooth(0.36, 0.48, p) * 0.0053 + smooth(0.45, 0.6, p) * 0.006 - smooth(0.86, 0.95, p) * 0.008;
    if (inside) lens.aperture = 0.005 * (1 - smooth(0.8, 0.86, v));

    // The last title reads over a darker hall.
    lens.fade = inside ? 1 : 1 - smooth(0.92, 0.97, p) * 0.35 * (1 - smooth(0, DIVE, v));
    const t = film.p + film.v;
    const line = lines.findIndex((l) => t >= l.from && t < l.to);
    const white = inside && lens.iris > 0.5;
    const switchable = film.p < 0.5;
    const ui = useFilm.getState();
    if (ui.line !== line || ui.switchable !== switchable || ui.white !== white) useFilm.setState({ line, switchable, white });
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
      const whole = (n: number) => Math.max(-1, Math.min(1, n));
      film.pointer.x = whole((e.clientX / size.width) * 2 - 1);
      film.pointer.y = whole(1 - (e.clientY / size.height) * 2);
      const at = place(e);
      if (film.v === 0) el.style.cursor = last !== null ? "grabbing" : handsOn() && at.on ? "grab" : "";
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

/** The one clock. GSAP's ticker moves the scroll first (scroll.ts) and then has the picture drawn. */
function Clock() {
  useEffect(() => {
    const tick = (time: number) => advance(time);
    gsap.ticker.add(tick);
    return () => gsap.ticker.remove(tick);
  }, []);
  return null;
}

/**
 * Gets the real picture ready behind the dust: shaders while the files are still coming, then textures, then a few
 * frames nobody sees. Done in small steps, so the loading screen never stops moving.
 */
function Warm({ assets, reflections, loaded, warm }: { assets: Assets; reflections: Reflections; loaded: { current: boolean }; warm: { current: boolean } }) {
  const { gl, scene, camera } = useThree();
  useEffect(() => {
    let live = true;
    const frame = () => new Promise<void>((done) => gsap.delayedCall(0.001, done));
    const plain = new Scene();
    const out = new Vector3();
    // Asking about errors makes the browser wait for each shader.
    gl.debug.checkShaderErrors = process.env.NODE_ENV !== "production";
    // Like three's own full-screen quad, which has no normals. The reflection maker's box has them.
    const sheet = (m: Material, normals = false) => {
      const g = new PlaneGeometry(2, 2);
      if (!normals) g.deleteAttribute("normal");
      return new Mesh(g, m);
    };
    /** `lit`: part of the hall, so it needs the hall's lights and shadows. Anything else must not have them, or it is the wrong shader. */
    const compile = (list: Object3D[], lit: boolean, tone = NoToneMapping as typeof gl.toneMapping) => {
      const before = gl.toneMapping;
      gl.toneMapping = tone;
      gl.setRenderTarget(tone === NoToneMapping ? lensWarm.target : null);
      const some = { isScene: true, traverseVisible: () => {}, traverse: (f: (o: Object3D) => void) => list.forEach(f) } as unknown as Object3D;
      gl.compile(some, camera, lit ? scene : plain);
      gl.setRenderTarget(null);
      gl.toneMapping = before;
    };
    const ready = () => {
      const list = (gl.info.programs ?? []) as unknown as { isReady(): boolean }[];
      return list.filter((x) => x.isReady()).length / Math.max(1, list.length);
    };
    (async () => {
      const seen: Record<string, Object3D> = {};
      scene.traverse((o) => {
        if (o instanceof Mesh || o instanceof Points) for (const m of [o.material].flat() as Material[]) seen[m.uuid + (o instanceof InstancedMesh)] ??= o;
      });
      const list = Object.values(seen);
      for (let i = 0; i < list.length; i += 2) {
        compile(list.slice(i, i + 2), true);
        await frame();
        if (!live) return;
      }
      for (const m of [...lensWarm.passes, ...reflections.materials]) {
        compile([sheet(m, reflections.materials.includes(m))], false);
        await frame();
        if (!live) return;
      }
      for (const s of [overlay.scene, overlay.word]) if (s) compile(s.children, false);
      if (lensWarm.last) compile([sheet(lensWarm.last)], false, AgXToneMapping);
      while (live && (ready() < 1 || !loaded.current)) {
        film.warmth = ready() * 0.5;
        await frame();
      }
      for (const t of Object.values(assets)) {
        if (!live) return;
        if (!(t instanceof Texture)) continue;
        gl.initTexture(t);
        await frame();
      }
      // Now each one is drawn once where nobody sees it, one to a frame. The first draw is when the graphics driver
      // does its share of the work, and when the model is sent over. All together that would freeze the page.
      const target = lensWarm.target;
      const mirror = new WebGLRenderTarget(64, 36, { type: HalfFloatType });
      const all: Object3D[] = [];
      scene.traverse((o) => o instanceof Mesh || o instanceof Points ? void all.push(o) : undefined);
      const vault = scene.getObjectByName("vault");
      const inVault = (o: Object3D | null): boolean => !!o && (o === vault || inVault(o.parent));
      const eye = new PerspectiveCamera(60, 1, 0.1, 400);
      for (let i = 0; i < all.length; i++) {
        const o = all[i];
        const shown = all.map((x) => x.visible);
        const parents: [Object3D, boolean][] = [];
        for (let x = o.parent; x; x = x.parent) parents.push([x, x.visible]);
        const cull = o.frustumCulled;
        all.forEach((x) => (x.visible = false));
        for (let x: Object3D | null = o; x; x = x.parent) x.visible = true;
        o.frustumCulled = false;
        eye.position.setFromMatrixPosition(o.matrixWorld).add(out.set(0.3, 1, 4));
        eye.layers.mask = o.layers.mask | 1;
        eye.updateMatrixWorld();
        gl.toneMapping = NoToneMapping;
        gl.setRenderTarget(target);
        gl.render(scene, eye);
        if (!inVault(o)) {
          gl.setRenderTarget(mirror);
          gl.render(scene, eye);
        }
        gl.setRenderTarget(null);
        o.frustumCulled = cull;
        all.forEach((x, j) => (x.visible = shown[j]));
        for (const [x, v] of parents) x.visible = v;
        // Small ones share a frame.
        film.warmth = 0.5 + (0.4 * i) / all.length;
        if (i % 3 === 2) await frame();
        if (!live) return;
      }
      mirror.dispose();
      const flat = (s: Object3D, to: typeof lensWarm.flat, tone = NoToneMapping as typeof gl.toneMapping) => {
        gl.toneMapping = tone;
        gl.autoClear = false;
        gl.setRenderTarget(to);
        gl.render(s, camera);
        gl.setRenderTarget(null);
        gl.autoClear = true;
        gl.toneMapping = NoToneMapping;
      };
      for (const m of [...lensWarm.passes, ...reflections.materials]) {
        flat(sheet(m, reflections.materials.includes(m)), lensWarm.flat);
        await frame();
        if (!live) return;
      }
      for (const s of [overlay.scene, overlay.word]) if (s) flat(s, lensWarm.flat);
      if (lensWarm.last) flat(sheet(lensWarm.last), null, AgXToneMapping);
      await frame();
      opening.real = true;
      for (let i = 0; i < 9; i++) await frame();
      film.warmth = 1;
      if (live) warm.current = true;
    })();
    return () => void (live = false);
  }, [gl, scene, camera, assets, reflections, loaded, warm]);
  return null;
}

function Stage({ assets, arrived, loaded }: { assets: Assets; arrived: Set<keyof Assets>; loaded: { current: boolean } }) {
  const [tier, setTier] = useState<Tier>("medium");
  const warm = useRef(false);
  const traveller = useRef<Group>(null);
  const { camera, setDpr, gl } = useThree();
  const reflections = useMemo(() => blankReflections(gl), [gl]);
  const wanted = useRef<Tier>(tier);
  const t = TIER[tier];
  useEffect(() => setDpr(Math.min(window.devicePixelRatio, t.dpr)), [setDpr, t.dpr]);
  useEffect(() => camera.layers.enable(NO_MIRROR), [camera]);
  useFrame(() => {
    // Changing quality costs a moment, so it waits until nobody is scrolling.
    if (wanted.current !== tier && pace() < 0.05) setTier(wanted.current);
  });
  const ready = useFilm((s) => s.ready);
  return (
    <>
      <Clock />
      <Direction />
      <Hands />
      <Hall assets={assets} mirrorSize={t.mirror} shadow={t.shadow} />
      <Machine assets={assets} hide={traveller} reflections={reflections} />
      <Colossi assets={assets} />
      <Rubble assets={assets} />
      <Rain />
      <Vault assets={assets} />
      <Traveller assets={assets} env={reflections.env.texture} body={traveller} />
      <Lens samples={t.samples} depthOfField={t.focus} exposure={1.55} />
      <Draft assets={assets} arrived={arrived} warm={warm} />
      <Warm assets={assets} reflections={reflections} loaded={loaded} warm={warm} />
      {ready && <AutoQuality tier={tier} onChange={(x) => void (wanted.current = x)} />}
      <Debug />
    </>
  );
}

function Debug() {
  const { gl, scene } = useThree();
  useEffect(() => {
    if (process.env.NODE_ENV !== "production") Object.assign(window, { __film: { film, lens, ui: useFilm, gl, scene, feed, opening } });
  }, [gl, scene]);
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

function Titles() {
  const { line, ready, view, sound, stage, hands, switchable, white } = useFilm();
  const [end, setEnd] = useState(false);
  const [hungry, setHungry] = useState(false);
  useEffect(() => {
    const t = setInterval(() => {
      const at = film.p + film.v;
      setEnd(at > ending.from && at < ending.to);
      setHungry(at > eater.from);
    }, 120);
    return () => clearInterval(t);
  }, []);
  return (
    <div className="titles" data-white={white} data-ready={ready}>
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
      </div>
      <Eater on={hungry} onBack={() => go(0)} />
      <p className="cue" data-on={ready && line === 0}>
        Scroll
      </p>
      <Loading />
    </div>
  );
}

export default function Film() {
  const [assets] = useState<Assets>(shells);
  const arrived = useRef(new Set<keyof Assets>());
  const loaded = useRef(false);
  const [failed, setFailed] = useState(false);
  const track = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let live = true;
    useFilm.setState({ loaded: 0, open: false, ready: false, line: 0, white: false });
    film.warmth = 0;
    let files = 0;
    const figure = setInterval(() => {
      if (!useFilm.getState().open) useFilm.setState({ loaded: files * 0.8 + film.warmth * 0.2 });
    }, 80);
    fill(assets, (name) => live && arrived.current.add(name), (part) => void (files = part)).then(
      () => void (loaded.current = live),
      () => live && setFailed(true),
    );
    return () => {
      live = false;
      clearInterval(figure);
    };
  }, [assets]);

  useEffect(() => {
    if (!track.current) return;
    const stop = startScroll(track.current);
    const key = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey) return;
      if (e.code === "KeyE") film.holding = e.type === "keydown" && handsOn();
      if (e.code === "KeyV" && e.type === "keydown" && !e.repeat && film.p < 0.5 && opening.done)
        useFilm.setState((s) => ({ view: s.view === "third" ? "first" : "third" }));
    };
    const release = () => (film.holding = false);
    window.addEventListener("keydown", key);
    window.addEventListener("keyup", key);
    window.addEventListener("blur", release);
    return () => {
      stop();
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
        <Canvas frameloop="never" shadows={{ type: PCFShadowMap }} camera={{ fov: 40, near: 0.1, far: 400 }} gl={{ antialias: false, powerPreference: "high-performance" }}>
          <Stage assets={assets} arrived={arrived.current} loaded={loaded} />
        </Canvas>
      </div>
      <Titles />
      <div ref={track} className="roll" />
    </Guard>
  );
}
