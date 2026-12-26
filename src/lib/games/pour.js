/*
 * Pour: jars of stacked colors. Pour the top color of one jar onto a jar whose top is the same
 * color (or into an empty jar), as much as fits. Done when every jar is empty or one color, full.
 *
 * Levels are made from their number, so level 12 is always the same puzzle, and every level is
 * checked with a solver before you see it.
 */
import { rng } from "./lilypad.js";

export const CAP = 4;

/** How a level is shaped. Starts at 7 colors and works up to 12. Every third level hides the layers under the top. */
export function levelShape(level) {
  const colors = Math.min(7 + Math.floor((level - 1) / 3), 12);
  return { colors, empty: 2, hidden: level % 3 === 0 };
}

const top = (t) => t[t.length - 1];
/** How many of the top color sit together at the top. */
const run = (t) => { let k = 0; const c = top(t); for (let i = t.length - 1; i >= 0 && t[i] === c; i--) k++; return k; };
export const full = (t) => t.length === CAP && run(t) === CAP;

/** Can you pour a into b? -> how many layers move (0 = no). */
export function canPour(jars, a, b) {
  if (a === b) return 0;
  const A = jars[a], B = jars[b];
  if (!A.length || B.length >= CAP) return 0;
  if (B.length && top(B) !== top(A)) return 0;
  return Math.min(run(A), CAP - B.length);
}
export function pour(jars, a, b) {
  const k = canPour(jars, a, b);
  if (!k) return null;
  const next = jars.map((t) => [...t]);
  for (let i = 0; i < k; i++) next[b].push(next[a].pop());
  return next;
}
export const solved = (jars) => jars.every((t) => !t.length || full(t));

const key = (jars) => jars.map((t) => t.join(",")).sort().join("|");

/** Finds a way through. -> list of [from, to] moves, or null. Gives up after `limit` states. */
export function solve(jars, limit = 150000) {
  const seen = new Set();
  const path = [];
  let states = 0;
  const go = (js) => {
    if (solved(js)) return true;
    if (++states > limit) return false;
    const k = key(js);
    if (seen.has(k)) return false;
    seen.add(k);
    const moves = [];
    for (let a = 0; a < js.length; a++) {
      const A = js[a];
      if (!A.length || full(A)) continue;
      const allSame = run(A) === A.length;
      let emptyTried = false;
      for (let b = 0; b < js.length; b++) {
        const n = canPour(js, a, b);
        if (!n) continue;
        if (!js[b].length) {
          if (allSame || emptyTried) continue; // moving a one-color jar into an empty one gets nowhere
          emptyTried = true;
        }
        // finishing a jar or merging into a matching jar first, empty jars last
        const score = (js[b].length ? 10 : 0) + (js[b].length + n === CAP && run(js[b]) + n >= CAP ? 20 : 0) + (n === run(A) ? 5 : 0);
        moves.push([score, a, b]);
      }
    }
    moves.sort((x, y) => y[0] - x[0]);
    for (const [, a, b] of moves) {
      path.push([a, b]);
      if (go(pour(js, a, b))) return true;
      path.pop();
    }
    return false;
  };
  return go(jars) ? path : null;
}

/** How often random play gets stuck (0 to 1). Higher means more traps. */
function trapRate(jars, r, plays = 40) {
  let stuck = 0;
  for (let p = 0; p < plays; p++) {
    let js = jars, last = null;
    for (let step = 0; step < 300; step++) {
      if (solved(js)) break;
      const moves = [];
      for (let a = 0; a < js.length; a++) for (let b = 0; b < js.length; b++) {
        if (!canPour(js, a, b) || (last && last[0] === b && last[1] === a) || full(js[a])) continue;
        if (!js[b].length && run(js[a]) === js[a].length) continue;
        moves.push([a, b]);
      }
      if (!moves.length) { stuck++; break; }
      last = moves[Math.floor(r() * moves.length)];
      js = pour(js, last[0], last[1]);
    }
  }
  return stuck / plays;
}

/** The jars for a level: { jars, colors, hidden }. Of a few solvable layouts, the one with the most traps. */
export function makeLevel(level) {
  const { colors, empty, hidden } = levelShape(level);
  const r = rng(`pour-${level}`);
  let best = null;
  for (let tries = 0; tries < 200 && !(best && best.n >= 6); tries++) {
    const layers = [];
    for (let c = 0; c < colors; c++) for (let i = 0; i < CAP; i++) layers.push(c);
    for (let i = layers.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [layers[i], layers[j]] = [layers[j], layers[i]]; }
    const jars = [];
    for (let c = 0; c < colors; c++) jars.push(layers.slice(c * CAP, c * CAP + CAP));
    for (let e = 0; e < empty; e++) jars.push([]);
    // no jar should start with 3+ of one color stacked together: too easy a start
    if (jars.some((t) => t.length && run(t) >= 3)) continue;
    if (!solve(jars)) continue;
    const traps = trapRate(jars, r);
    if (!best || traps > best.traps) best = { jars, traps, n: (best?.n || 0) + 1 };
    else best.n++;
  }
  return best && { jars: best.jars, colors, hidden, traps: best.traps };
}
