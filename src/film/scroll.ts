import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import Lenis from "lenis";
import { film } from "./state";

/**
 * One clock runs everything. On each tick Lenis moves the page, its position becomes film.s, and then the picture is drawn
 * (see Clock in Film.tsx). Scroll and picture can never be a frame apart.
 */
let lenis: Lenis | null = null;

export const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Starts at the top and locked, until `release`. */
export function startScroll(track: HTMLElement) {
  gsap.registerPlugin(ScrollTrigger);
  history.scrollRestoration = "manual";
  scrollTo(0, 0);
  film.s = 0;
  const still = calm();
  const l = new Lenis({ autoRaf: false, lerp: 0.085, wheelMultiplier: 0.9, smoothWheel: !still });
  l.stop();
  // Lenis already smooths a wheel, and knows the place to a fraction of a pixel. The page itself only moves in whole
  // ones, which shows at the slow end of a scroll. A finger scrolls the page natively, so ScrollTrigger smooths that.
  const finger = !still && matchMedia("(pointer: coarse)").matches;
  const tween = finger ? gsap.to(film, { s: 1, ease: "none", scrollTrigger: { trigger: track, start: "top top", end: "bottom bottom", scrub: 0.35 } }) : null;
  if (finger) l.on("scroll", ScrollTrigger.update);
  const tick = (time: number) => {
    l.raf(time * 1000);
    if (!finger) film.s = Math.min(1, Math.max(0, l.progress));
  };
  gsap.ticker.add(tick, false, true);
  lenis = l;
  return () => {
    gsap.ticker.remove(tick);
    tween?.scrollTrigger?.kill();
    tween?.kill();
    l.destroy();
    if (lenis === l) lenis = null;
  };
}

export const release = () => {
  // From here on a slow frame must never make the page lag behind the finger.
  gsap.ticker.lagSmoothing(0);
  ScrollTrigger.refresh();
  lenis?.start();
};

/** Pixels per frame, about. */
export const pace = () => Math.abs(lenis?.velocity ?? 0);

/** Runs the film to a point, 0 to 1. */
export function go(p: number) {
  if (!lenis) return;
  const far = Math.abs(p - film.s);
  lenis.scrollTo(p * lenis.limit, {
    immediate: calm(), lock: true, duration: 1.1 + far * 2.2,
    easing: (t) => (t < 0.5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2),
  });
}
