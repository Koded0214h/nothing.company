"use client";
import gsap from "gsap";
import { useCallback, useEffect, useRef, useState } from "react";
import { conversations } from "@/content/dialogue";
import { documents } from "@/content/documents";
import { locations } from "@/content/locations";
import { rig } from "@/engine/camera/CameraRig";
import { bindInput, isMoving, lockPointer, releaseAll, input } from "@/engine/input/input";
import { interactWithTarget, useTarget } from "@/engine/interaction/interaction";
import type { QualitySetting } from "@/engine/quality/quality";
import { changeSettings, choose, endTalk, stopReading, toggleCamera, useGame } from "@/state/game";
import { controls } from "./text";

const canvas = () => document.querySelector<HTMLCanvasElement>(".stage canvas");
const game = useGame.getState;

function enter() {
  if (game().mode !== "entry" || !game().ready) return;
  useGame.setState({ mode: "explore" });
  gsap.to(rig, { cinematic: 0, duration: game().settings.reducedMotion ? 0 : 2.6, ease: "power3.inOut" });
}

function resume() {
  useGame.setState({ mode: "explore" });
}

/** Wires the keyboard and mouse to whatever mode the visitor is in. */
function useControls() {
  useEffect(() => {
    const el = document.querySelector<HTMLElement>(".stage");
    const surface = canvas();
    if (!el || !surface) return;
    const unbind = bindInput(surface, {
      active: () => game().mode === "explore",
      onLockLost: () => {
        if (game().mode === "explore") useGame.setState({ mode: "paused" });
      },
      onPress: (code, e) => {
        const { mode } = game();
        if (mode === "explore") {
          // Moving during the arrival shot means the visitor has seen enough of it.
          if (rig.cinematic > 0 && /^(Key[WASD]|Arrow|Space|Escape)/.test(code)) {
            gsap.killTweensOf(rig);
            gsap.to(rig, { cinematic: 0, duration: 0.35 });
          }
          if (code === "KeyE") interactWithTarget();
          else if (code === "KeyV") toggleCamera();
          else if (code === "Escape") useGame.setState({ mode: "paused" });
        } else if (mode === "talk") {
          const n = /^(?:Digit|Numpad)([1-9])$/.exec(code);
          if (n) choose(Number(n[1]) - 1);
          else if (code === "Escape") endTalk();
        } else if (mode === "read") {
          if (code === "Escape" || code === "KeyE") {
            e.preventDefault();
            stopReading();
          }
        } else if (mode === "paused" && code === "Escape") resume();
      },
    });
    const stop = useGame.subscribe((s, before) => {
      if (s.mode === before.mode) return;
      if (s.mode === "explore") lockPointer(surface);
      else {
        releaseAll();
        if (document.pointerLockElement) document.exitPointerLock();
      }
    });
    return () => {
      unbind();
      stop();
    };
  }, []);
}

/** Moves focus into a panel when it opens, so every panel works from the keyboard. */
function useFocus<T extends HTMLElement>(key?: unknown) {
  const ref = useRef<T>(null);
  useEffect(() => ref.current?.focus({ preventScroll: true }), [key]);
  return ref;
}

function Entry() {
  const ready = useGame((s) => s.ready);
  const button = useFocus<HTMLButtonElement>(ready);
  return (
    <section className="entry" aria-label="Arrival">
      <h1>
        NOTHING<sup>™</sup>
      </h1>
      <div className="entry-foot">
        <p>The campus is open today. Nothing is scheduled.</p>
        <button ref={button} className="primary" disabled={!ready} onClick={enter}>
          {ready ? "Enter campus" : "Preparing nothing"}
        </button>
      </div>
    </section>
  );
}

function Arrival() {
  const id = useGame((s) => s.location);
  const mode = useGame((s) => s.mode);
  const place = locations[id];
  if (mode === "entry") return null;
  return (
    <div className="arrival" key={id} role="status">
      <p className="place">{place.name}</p>
      <p>{place.line}</p>
      {place.number && <p className="number">{place.number}</p>}
    </div>
  );
}

function Hint() {
  const [shown, setShown] = useState(true);
  useEffect(() => {
    let moved = 0;
    const timer = setInterval(() => {
      if (game().mode === "explore" && isMoving() && ++moved > 12) setShown(false);
    }, 250);
    return () => clearInterval(timer);
  }, []);
  return (
    <dl className="hint" data-hidden={!shown}>
      {controls.slice(0, 6).map(([k, v]) => (
        <div key={k}>
          <dt>{k}</dt>
          <dd>{v}</dd>
        </div>
      ))}
    </dl>
  );
}

function Prompt() {
  const { id, name, label } = useTarget();
  return (
    <div className="prompt" data-hidden={!id} role="status">
      <kbd>E</kbd>
      <span>
        <b>{name}</b>
        {label}
      </span>
    </div>
  );
}

function Talk() {
  const talk = useGame((s) => s.talk)!;
  const first = useFocus<HTMLButtonElement>(talk.line);
  const c = conversations[talk.id];
  const line = c.lines[talk.line];
  return (
    <section className="talk" role="dialog" aria-label={c.speaker}>
      <div className="panel">
        <h2>{c.speaker}</h2>
        <p aria-live="polite" key={talk.line}>
          {line.text}
        </p>
        <ol>
          {line.choices.map((choice, i) => (
            <li key={choice.say}>
              <button ref={i === 0 ? first : undefined} onClick={() => choose(i)}>
                <kbd>{i + 1}</kbd>
                {choice.say}
              </button>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

function Document() {
  const doc = documents[useGame((s) => s.doc)!];
  const close = useFocus<HTMLButtonElement>();
  return (
    <section className="cover" role="dialog" aria-label={doc.title} onClick={stopReading}>
      <article className="paper" onClick={(e) => e.stopPropagation()}>
        <h2>{doc.title}</h2>
        {doc.body?.map((t) => <p key={t}>{t}</p>)}
        {doc.rows && (
          <dl>
            {doc.rows.map(([a, b]) => (
              <div key={a}>
                <dt>{a}</dt>
                <dd>{b}</dd>
              </div>
            ))}
          </dl>
        )}
        {doc.footer && <p className="footer">{doc.footer}</p>}
        <button ref={close} className="primary" onClick={stopReading}>
          Put it back
        </button>
      </article>
    </section>
  );
}

function Options<T extends string>({ name, value, options, onChange }: {
  name: string;
  value: T;
  options: [T, string][];
  onChange: (v: T) => void;
}) {
  return (
    <fieldset>
      <legend>{name}</legend>
      <div className="options">
        {options.map(([v, text]) => (
          <label key={v}>
            <input type="radio" name={name} checked={value === v} onChange={() => onChange(v)} />
            <span>{text}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function Pause() {
  const s = useGame((g) => g.settings);
  const first = useFocus<HTMLButtonElement>();
  const [full, setFull] = useState(false);
  useEffect(() => {
    const sync = () => setFull(document.fullscreenElement !== null);
    sync();
    document.addEventListener("fullscreenchange", sync);
    return () => document.removeEventListener("fullscreenchange", sync);
  }, []);
  return (
    <section className="cover" role="dialog" aria-label="Paused">
      <div className="paper menu">
        <h2>Paused</h2>
        <p>Everything is as you left it.</p>
        <button ref={first} className="primary" onClick={resume}>
          Carry on
        </button>
        <Options
          name="Perspective"
          value={s.camera}
          options={[["third", "Third person"], ["first", "First person"]]}
          onChange={(camera) => changeSettings({ camera })}
        />
        <Options<QualitySetting>
          name="Graphics"
          value={s.quality}
          options={[["auto", "Automatic"], ["low", "Low"], ["medium", "Medium"], ["high", "High"]]}
          onChange={(quality) => changeSettings({ quality })}
        />
        <label className="row">
          Look sensitivity
          <input
            type="range"
            min={0.2}
            max={2.5}
            step={0.1}
            value={s.sensitivity}
            onChange={(e) => changeSettings({ sensitivity: Number(e.target.value) })}
          />
        </label>
        <label className="row">
          Reduced motion
          <input type="checkbox" checked={s.reducedMotion} onChange={(e) => changeSettings({ reducedMotion: e.target.checked })} />
        </label>
        <label className="row">
          Fullscreen
          <input
            type="checkbox"
            checked={full}
            onChange={() => {
              const done = document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen();
              done.catch(() => {});
            }}
          />
        </label>
        <dl>
          {controls.map(([k, v]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}

export default function Interface() {
  const mode = useGame((s) => s.mode);
  const camera = useGame((s) => s.settings.camera);
  const sensitivity = useGame((s) => s.settings.sensitivity);
  useControls();
  useEffect(() => void (input.sensitivity = sensitivity), [sensitivity]);
  const exploring = mode === "explore";
  const stay = useCallback((e: { preventDefault(): void }) => e.preventDefault(), []);
  return (
    <div className="interface" data-mode={mode} onContextMenu={stay}>
      {mode === "entry" ? (
        <Entry />
      ) : (
        <>
          <div className="hud" data-hidden={!exploring}>
            <p className="mark">NOTHING™</p>
            <Arrival />
            <Hint />
            {camera === "first" && <i className="dot" />}
            <Prompt />
          </div>
          {mode === "talk" && <Talk />}
          {mode === "read" && <Document />}
          {mode === "paused" && <Pause />}
        </>
      )}
    </div>
  );
}
