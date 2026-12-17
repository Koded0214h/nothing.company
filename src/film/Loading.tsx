"use client";
import { useEffect, useRef } from "react";
import { useFilm } from "./state";
import { tasks } from "./script";

/** Also what the server sends, so something is on screen before any of the film's code has arrived. */
export function Loading() {
  const { loaded, task, open } = useFilm();
  const number = useRef<HTMLSpanElement>(null);
  const bar = useRef<HTMLSpanElement>(null);
  const goal = useRef(0);
  goal.current = open ? 1 : loaded;
  useEffect(() => {
    // The figure runs after the truth instead of jumping to it.
    let shown = 0;
    let then = performance.now();
    let frame = requestAnimationFrame(function run(now) {
      shown += (goal.current - shown) * (1 - Math.exp(-(now - then) / 260));
      if (goal.current - shown < 0.004) shown = goal.current;
      then = now;
      if (number.current) number.current.textContent = String(Math.round(shown * 100));
      if (bar.current) bar.current.style.scale = `${shown} 1`;
      frame = requestAnimationFrame(run);
    });
    return () => cancelAnimationFrame(frame);
  }, []);
  return (
    <div className="loading" data-on={!open} role="progressbar" aria-label="Loading" aria-valuenow={Math.round(loaded * 100)} aria-hidden={open}>
      <p key={task}>{task || tasks.start}</p>
      <b>
        <span ref={number}>0</span>
        <small>%</small>
      </b>
      <i><span ref={bar} /></i>
    </div>
  );
}
