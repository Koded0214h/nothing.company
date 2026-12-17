"use client";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { feed } from "./Vault";
import { eater } from "./script";

/** Type anything you would like rid of. Nothing is sent or stored: the word only ever exists on this page. */
export function Eater({ on, onBack }: { on: boolean; onBack: () => void }) {
  const [word, setWord] = useState("");
  const [gone, setGone] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const timer = useRef(0);
  useEffect(() => () => clearTimeout(timer.current), []);
  useEffect(() => {
    // A keyboard that opens by itself on a phone would cover the void.
    if (!on) return input.current?.blur();
    if (!matchMedia("(hover: hover)").matches) return;
    // Nothing can be focused while it is still hidden, which it is for the first moment of fading in.
    const t = window.setTimeout(() => input.current?.focus({ preventScroll: true }), 120);
    return () => clearTimeout(t);
  }, [on]);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const text = word.trim();
    if (!text || busy || !input.current) return;
    const style = getComputedStyle(input.current);
    feed.give?.(text, input.current.getBoundingClientRect(), `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`);
    setWord("");
    setBusy(true);
    timer.current = window.setTimeout(() => {
      setGone((g) => [...g, text]);
      setBusy(false);
      if (matchMedia("(hover: hover)").matches) input.current?.focus({ preventScroll: true });
    }, 3100);
  };
  const last = gone.at(-1);
  return (
    <form className="eater" data-on={on} aria-hidden={!on} onSubmit={submit}>
      <label htmlFor="take">{gone.length ? eater.again : eater.ask}</label>
      <input
        id="take" ref={input} value={word} maxLength={26} autoComplete="off" spellCheck={false} enterKeyHint="go" tabIndex={on ? 0 : -1}
        placeholder={busy ? "" : eater.examples[gone.length % eater.examples.length]} readOnly={busy} onChange={(e) => setWord(e.target.value)}
      />
      <button type="submit" tabIndex={on ? 0 : -1} disabled={busy || !word.trim()}>
        {eater.button}
      </button>
      <p aria-live="polite">{busy ? "" : last ? `“${last}” is gone. ${eater.after[(gone.length - 1) % eater.after.length]}` : eater.note}</p>
      <button type="button" className="back" tabIndex={on ? 0 : -1} onClick={onBack}>
        Go back to the beginning
      </button>
    </form>
  );
}
