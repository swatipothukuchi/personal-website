/*
 * Lily Pads: an N×N pond split into N colored patches. Place one duck in every row, every column
 * and every patch, and no two ducks may touch, not even at a corner.
 *
 * Puzzles are made here, not stored: a seed (the date, or a practice number) always gives the
 * same pond. Every pond has exactly one answer and can be finished by reasoning alone.
 * "Hard" ponds need the deeper step below (try a cell, see that it breaks a row, column or patch).
 */

/** Small seeded random number generator (mulberry32). */
export function rng(seed) {
  let a = typeof seed === "number" ? seed >>> 0 : hashStr(String(seed));
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function hashStr(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}
const shuffle = (arr, r) => { for (let i = arr.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [arr[i], arr[j]] = [arr[j], arr[i]]; } return arr; };

const touches = (a, b, n) => Math.abs(Math.floor(a / n) - Math.floor(b / n)) <= 1 && Math.abs((a % n) - (b % n)) <= 1;

/** A random answer: one duck per row and column, none touching. -> col for each row */
function randomAnswer(n, r) {
  const cols = new Array(n);
  const used = new Array(n).fill(false);
  const go = (row) => {
    if (row === n) return true;
    for (const c of shuffle([...Array(n).keys()], r)) {
      if (used[c] || (row > 0 && Math.abs(cols[row - 1] - c) <= 1)) continue;
      used[c] = true; cols[row] = c;
      if (go(row + 1)) return true;
      used[c] = false;
    }
    return false;
  };
  go(0);
  return cols;
}

/** Grow N patches out from the answer's ducks until the pond is full. Uneven sizes make better puzzles. */
function growRegions(n, cols, r) {
  const reg = new Array(n * n).fill(-1);
  const weight = [];
  cols.forEach((c, row) => { reg[row * n + c] = row; weight.push(0.3 + r() * 1.7); });
  let left = n * n - n;
  const nbrs = (i) => { const out = [], y = Math.floor(i / n), x = i % n; if (y) out.push(i - n); if (y < n - 1) out.push(i + n); if (x) out.push(i - 1); if (x < n - 1) out.push(i + 1); return out; };
  while (left > 0) {
    // pick a patch (bigger weight grows more), then one of its free edges
    const total = weight.reduce((a, b) => a + b, 0);
    let pick = r() * total, k = 0;
    while (pick > weight[k]) { pick -= weight[k]; k++; }
    const edge = [];
    for (let i = 0; i < n * n; i++) if (reg[i] === k) for (const j of nbrs(i)) if (reg[j] === -1) edge.push(j);
    if (!edge.length) { weight[k] = 0.0001; continue; }
    reg[edge[Math.floor(r() * edge.length)]] = k;
    left--;
  }
  return reg;
}

/** How many answers (stops at 2). */
export function countSolutions(n, reg, limit = 2) {
  let count = 0;
  const colUsed = new Array(n).fill(false), regUsed = new Array(n).fill(false);
  const cols = [];
  const go = (row) => {
    if (count >= limit) return;
    if (row === n) { count++; return; }
    for (let c = 0; c < n; c++) {
      const g = reg[row * n + c];
      if (colUsed[c] || regUsed[g] || (row > 0 && Math.abs(cols[row - 1] - c) <= 1)) continue;
      colUsed[c] = regUsed[g] = true; cols[row] = c;
      go(row + 1);
      colUsed[c] = regUsed[g] = false;
    }
  };
  go(0);
  return count;
}

/** An answer other than `answer`, or null. -> col per row */
function otherAnswer(n, reg, answer) {
  const colUsed = new Array(n).fill(false), regUsed = new Array(n).fill(false);
  const cols = [];
  let found = null;
  const go = (row) => {
    if (found) return;
    if (row === n) { if (cols.some((c, i) => c !== answer[i])) found = [...cols]; return; }
    for (let c = 0; c < n; c++) {
      const g = reg[row * n + c];
      if (colUsed[c] || regUsed[g] || (row > 0 && Math.abs(cols[row - 1] - c) <= 1)) continue;
      colUsed[c] = regUsed[g] = true; cols[row] = c;
      go(row + 1);
      colUsed[c] = regUsed[g] = false;
      if (found) return;
    }
  };
  go(0);
  return found;
}
const connected = (n, reg, g) => {
  const cells = reg.map((x, i) => (x === g ? i : -1)).filter((i) => i >= 0);
  if (!cells.length) return false;
  const seen = new Set([cells[0]]), stack = [cells[0]];
  while (stack.length) {
    const i = stack.pop(), y = Math.floor(i / n), x = i % n;
    for (const j of [y ? i - n : -1, y < n - 1 ? i + n : -1, x ? i - 1 : -1, x < n - 1 ? i + 1 : -1]) if (j >= 0 && reg[j] === g && !seen.has(j)) { seen.add(j); stack.push(j); }
  }
  return seen.size === cells.length;
};
/** Moves squares between patches until `answer` is the only answer. Returns false if it gets stuck. */
function makeUnique(n, reg, answer, r) {
  const isDuck = new Set(answer.map((c, row) => row * n + c));
  for (let step = 0; step < 80; step++) {
    const alt = otherAnswer(n, reg, answer);
    if (!alt) return true;
    const moves = [];
    alt.forEach((c, row) => {
      const i = row * n + c;
      if (isDuck.has(i)) return;
      const y = row, x = c;
      for (const j of [y ? i - n : -1, y < n - 1 ? i + n : -1, x ? i - 1 : -1, x < n - 1 ? i + 1 : -1]) if (j >= 0 && reg[j] !== reg[i]) moves.push([i, reg[j]]);
    });
    shuffle(moves, r);
    let done = false;
    for (const [i, g] of moves) {
      const old = reg[i];
      reg[i] = g;
      if (connected(n, reg, old)) { done = true; break; }
      reg[i] = old;
    }
    if (!done) return false;
  }
  return false;
}

/**
 * Solves the way a person would. Returns { solved, deep } where deep counts the times it needed
 * the harder step: "if a duck went here, some row, column or patch would have nowhere left".
 */
export function grade(n, reg) {
  const N = n * n;
  const open = new Array(N).fill(true); // could still hold a duck
  const duck = new Array(N).fill(false);
  const units = [];
  for (let i = 0; i < n; i++) {
    units.push([...Array(n).keys()].map((c) => i * n + c));
    units.push([...Array(n).keys()].map((y) => y * n + i));
    units.push([...Array(N).keys()].filter((x) => reg[x] === i));
  }
  const unitsOf = (i) => units.filter((u) => u.includes(i));
  const place = (i, o = open, d = duck) => {
    d[i] = true;
    for (let j = 0; j < N; j++) if (j !== i && (touches(i, j, n) || Math.floor(j / n) === Math.floor(i / n) || j % n === i % n || reg[j] === reg[i])) o[j] = false;
  };
  const broken = (o, d) => units.some((u) => !u.some((x) => d[x]) && !u.some((x) => o[x] && !d[x]));
  let deep = 0;
  for (let guard = 0; guard < 400; guard++) {
    if (duck.filter(Boolean).length === n) return { solved: true, deep };
    // 1. a row, column or patch with one spot left
    const single = units.find((u) => !u.some((x) => duck[x]) && u.filter((x) => open[x]).length === 1);
    if (single) { place(single.find((x) => open[x])); continue; }
    // 2. a group of k patches that sits entirely inside k rows (or columns) owns those rows
    let moved = false;
    for (const axis of [0, 1]) {
      const lineOf = (x) => (axis ? x % n : Math.floor(x / n));
      const spans = [];
      for (let g = 0; g < n; g++) {
        if (duck.some((x, i) => x && reg[i] === g)) continue;
        const lines = new Set([...Array(N).keys()].filter((x) => reg[x] === g && open[x]).map(lineOf));
        spans.push({ g, lines });
      }
      for (const a of spans) {
        const group = spans.filter((b) => [...b.lines].every((l) => a.lines.has(l)));
        if (group.length === a.lines.size) {
          const gs = new Set(group.map((b) => b.g));
          for (let x = 0; x < N; x++) if (open[x] && a.lines.has(lineOf(x)) && !gs.has(reg[x])) { open[x] = false; moved = true; }
        }
      }
    }
    if (moved) continue;
    // 3. the deep step: try each open cell; if it leaves some unit empty, it can't hold a duck
    for (let i = 0; i < N && !moved; i++) {
      if (!open[i] || duck[i]) continue;
      const o = [...open], d = [...duck];
      place(i, o, d);
      if (broken(o, d)) { open[i] = false; moved = true; deep++; }
    }
    if (!moved) return { solved: false, deep };
  }
  return { solved: false, deep };
}

/**
 * A pond for this seed. level: "medium" | "hard". -> { n, reg, answer: [col per row], deep }
 */
export function makePond(seed, { n = 9, level = "hard" } = {}) {
  const r = rng(seed);
  let best = null;
  for (let tries = 0; tries < 300; tries++) {
    const answer = randomAnswer(n, r);
    const perm = shuffle([...Array(n).keys()], r); // so a patch's color says nothing about where its duck is
    const reg = growRegions(n, answer, r).map((g) => perm[g]);
    if (!makeUnique(n, reg, answer, r) || countSolutions(n, reg) !== 1) continue;
    const g = grade(n, reg);
    if (!g.solved) continue;
    const pond = { n, reg, answer, deep: g.deep };
    if (level === "medium" ? g.deep <= 2 : g.deep >= 3) return pond;
    if (!best || (level === "hard" ? g.deep > best.deep : g.deep < best.deep)) best = pond;
    if (tries > 40 && best) return best;
  }
  return best;
}

/** What's wrong with the ducks placed so far: cells that clash. */
export function clashes(n, reg, ducks) {
  const bad = new Set();
  const list = [...ducks];
  for (let a = 0; a < list.length; a++) for (let b = a + 1; b < list.length; b++) {
    const i = list[a], j = list[b];
    if (Math.floor(i / n) === Math.floor(j / n) || i % n === j % n || reg[i] === reg[j] || touches(i, j, n)) { bad.add(i); bad.add(j); }
  }
  return bad;
}
export const isSolved = (n, reg, ducks) => ducks.size === n && clashes(n, reg, ducks).size === 0;
