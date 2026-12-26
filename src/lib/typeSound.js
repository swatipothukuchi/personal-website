/* A soft keyboard click while you type in a note. Made on the fly with Web Audio, no sound files. */
import { useEffect, useState } from "react";

const KEY = "home:typing-sound";
let on = (() => { try { return localStorage.getItem(KEY) !== "off"; } catch { return true; } })();
const subs = new Set();
let ctx = null;
let noise = null;

function audio() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    // a short buffer of white noise, reused for every click
    noise = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.06), ctx.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  if (ctx.state === "suspended") ctx.resume();
  return ctx;
}

/** kind: "key" | "space" | "enter" | "back" */
export function click(kind = "key") {
  const a = audio();
  if (!a) return;
  const t = a.currentTime;
  const jitter = 0.85 + Math.random() * 0.3;
  const freq = { key: 2600, space: 1200, enter: 900, back: 1900 }[kind] * jitter;
  const len = { key: 0.035, space: 0.05, enter: 0.07, back: 0.035 }[kind];
  const vol = { key: 0.22, space: 0.26, enter: 0.3, back: 0.18 }[kind] * (0.8 + Math.random() * 0.4);

  const src = a.createBufferSource();
  src.buffer = noise;
  const band = a.createBiquadFilter();
  band.type = "bandpass";
  band.frequency.value = freq;
  band.Q.value = 1.4;
  const g = a.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(vol, t + 0.002);
  g.gain.exponentialRampToValueAtTime(0.0008, t + len);
  src.connect(band).connect(g).connect(a.destination);
  src.start(t);
  src.stop(t + len + 0.01);

  // a little low "thock" under the bigger keys
  if (kind !== "key" && kind !== "back") {
    const o = a.createOscillator();
    o.frequency.setValueAtTime(kind === "enter" ? 140 : 180, t);
    o.frequency.exponentialRampToValueAtTime(70, t + 0.06);
    const og = a.createGain();
    og.gain.setValueAtTime(vol * 0.5, t);
    og.gain.exponentialRampToValueAtTime(0.0008, t + 0.07);
    o.connect(og).connect(a.destination);
    o.start(t);
    o.stop(t + 0.08);
  }
}

function onKey(e) {
  if (!on || e.repeat || e.metaKey || e.ctrlKey || e.altKey || e.isComposing) return;
  const el = e.target;
  if (!(el instanceof Element) || !el.closest(".note-full")) return;
  if (!el.closest(".note-body, .doc-title")) return;
  const k = e.key;
  if (k === " ") click("space");
  else if (k === "Enter") click("enter");
  else if (k === "Backspace" || k === "Delete") click("back");
  else if (k.length === 1) click("key");
}

let listening = false;
function listen() {
  if (listening || typeof document === "undefined") return;
  listening = true;
  document.addEventListener("keydown", onKey, true);
}

export function setTypingSound(v) {
  on = v;
  try { localStorage.setItem(KEY, v ? "on" : "off"); } catch { /* private mode */ }
  subs.forEach((f) => f(v));
}

/** [on, setOn] — also starts listening for keys the first time a note opens. */
export function useTypingSound() {
  const [v, setV] = useState(on);
  useEffect(() => { listen(); subs.add(setV); return () => subs.delete(setV); }, []);
  return [v, setTypingSound];
}
