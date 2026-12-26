import { forwardRef, useEffect, useMemo, useRef, useState } from "react";
import { Undo2, RotateCcw, Lightbulb, Eraser, ArrowRight, Shuffle } from "lucide-react";
import { PageHead, Seg } from "../lib/ui";
import { addDays, todayISO } from "../lib/util";
import { makePond, clashes, isSolved } from "../lib/games/lilypad";
import { makeLevel, canPour, pour, solved as jarsSolved, CAP, full } from "../lib/games/pour";
import BioGame from "../lib/games/BioGame";

const fmt = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const keep = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* full or private */ } };

export default function GamesPage({ s, notify }) {
  const [games, saveGames, loaded] = s.games;
  const [game, setGameState] = useState(() => localStorage.getItem("home:game") || "lily");
  const setGame = (g) => { setGameState(g); localStorage.setItem("home:game", g); };
  return (
    <>
      <PageHead title="Games">
        <Seg label="Game" value={game} onChange={setGame} options={[{ value: "lily", label: "Lily pads" }, { value: "pour", label: "Pour" }, { value: "bio", label: "Bio" }]} />
      </PageHead>
      {game === "lily" ? <LilyPads games={games} saveGames={saveGames} notify={notify} /> : game === "bio" ? <BioGame games={games} saveGames={saveGames} notify={notify} /> : <Pour games={games} saveGames={saveGames} notify={notify} loaded={loaded} />}
    </>
  );
}

/* ------------------------------------------------------------------ Lily pads */

/** Days in a row with the daily pond solved, counting back from today (or yesterday, if today isn't done yet). */
function streakOf(done) {
  let d = todayISO();
  if (!done[d]) d = addDays(d, -1);
  let n = 0;
  while (done[d]) { n++; d = addDays(d, -1); }
  return n;
}

function LilyPads({ games, saveGames, notify }) {
  const today = todayISO();
  const [mode, setMode] = useState("daily");
  const [size, setSize] = useState(() => load("home:lily-size", 9));
  const [practice, setPractice] = useState(() => load("home:lily-practice", 1));
  const daily = games.lily || {};
  const seed = mode === "daily" ? `lily-${today}` : `lily-practice-${size}-${practice}`;
  const n = mode === "daily" ? 9 : size;
  const pond = useMemo(() => makePond(seed, { n, level: "hard" }), [seed, n]);
  const saveKey = `home:lily:${seed}`;

  // marks: cell -> 1 (no duck here) | 2 (duck)
  const [marks, setMarks] = useState({});
  const [secs, setSecs] = useState(0);
  const [hints, setHints] = useState(0);
  const [won, setWon] = useState(false);
  useEffect(() => {
    const saved = load(saveKey, null);
    const doneBefore = mode === "daily" && daily[today];
    setMarks(saved?.marks || (doneBefore ? Object.fromEntries(pond.answer.map((c, r) => [r * n + c, 2])) : {}));
    setSecs(saved?.secs || (doneBefore ? daily[today].secs : 0));
    setHints(saved?.hints || 0);
    setWon(!!doneBefore || !!saved?.won);
  }, [saveKey]); // eslint-disable-line react-hooks/exhaustive-deps

  // timer: only while the page is showing and the pond isn't solved
  useEffect(() => {
    if (won) return;
    const t = setInterval(() => { if (document.visibilityState === "visible") setSecs((x) => x + 1); }, 1000);
    return () => clearInterval(t);
  }, [won, saveKey]);
  useEffect(() => { keep(saveKey, { marks, secs, hints, won }); }, [marks, secs, hints, won, saveKey]);

  const ducks = useMemo(() => new Set(Object.keys(marks).filter((k) => marks[k] === 2).map(Number)), [marks]);
  const bad = useMemo(() => clashes(n, pond.reg, ducks), [n, pond, ducks]);

  const finish = (m, h) => {
    const d = new Set(Object.keys(m).filter((k) => m[k] === 2).map(Number));
    if (!isSolved(n, pond.reg, d)) return;
    setWon(true);
    if (mode === "daily" && !daily[today]) {
      const next = { ...daily, [today]: { secs, hints: h } };
      saveGames({ lily: next }, `Solved in ${fmt(secs)}${h ? ` with ${h} hint${h > 1 ? "s" : ""}` : ""}. ${streakOf(next)}-day streak.`);
    } else notify(`Solved in ${fmt(secs)}.`);
  };
  const tap = (i) => {
    if (won) return;
    const m = { ...marks, [i]: ((marks[i] || 0) + 1) % 3 };
    if (!m[i]) delete m[i];
    setMarks(m);
    finish(m, hints);
  };
  const hint = () => {
    if (won) return;
    // first fix a wrong duck, else show one more right one
    const wrong = [...ducks].find((i) => pond.answer[Math.floor(i / n)] !== i % n);
    const m = { ...marks };
    if (wrong != null) { m[wrong] = 1; notify("That duck was in the wrong spot."); }
    else {
      const row = pond.answer.findIndex((c, r) => m[r * n + c] !== 2);
      if (row < 0) return;
      m[row * n + pond.answer[row]] = 2;
    }
    setMarks(m); setHints(hints + 1);
    finish(m, hints + 1);
  };

  const border = (i) => {
    const y = Math.floor(i / n), x = i % n, g = pond.reg[i];
    const edge = (j, ok) => (ok && pond.reg[j] === g ? "1px solid var(--lp-line)" : "3px solid var(--lp-edge)");
    return { borderTop: edge(i - n, y > 0), borderLeft: edge(i - 1, x > 0), borderBottom: y === n - 1 ? "3px solid var(--lp-edge)" : undefined, borderRight: x === n - 1 ? "3px solid var(--lp-edge)" : undefined };
  };
  const doneToday = daily[today];
  const streak = streakOf(daily);

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_18rem] items-start">
      <section className="panel p-4">
        <div className="flex flex-wrap items-center gap-2 mb-3">
          <Seg label="Pond" value={mode} onChange={setMode} options={[{ value: "daily", label: "Today's pond" }, { value: "practice", label: "Practice" }]} />
          {mode === "practice" && <>
            <Seg label="Size" value={String(size)} onChange={(v) => { setSize(Number(v)); keep("home:lily-size", Number(v)); }} options={["8", "9", "10"]} />
            <button className="btn btn-sm" onClick={() => { const p = practice + 1; setPractice(p); keep("home:lily-practice", p); }}><Shuffle size={14} /> New pond</button>
          </>}
          <span className="ml-auto muted" style={{ fontVariantNumeric: "tabular-nums" }}>{won ? "Solved · " : ""}{fmt(secs)}{hints ? ` · ${hints} hint${hints > 1 ? "s" : ""}` : ""}</span>
        </div>
        <div className="lily" style={{ gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))`, maxWidth: n * 56 }}>
          {pond.reg.map((g, i) => (
            <button key={i} className={`lily-cell${bad.has(i) ? " is-bad" : ""}${won ? " is-won" : ""}`} style={{ background: `var(--lp-${g})`, ...border(i) }}
              onClick={() => tap(i)} aria-label={`Row ${Math.floor(i / n) + 1}, column ${(i % n) + 1}: ${marks[i] === 2 ? "duck" : marks[i] === 1 ? "marked empty" : "empty"}`}>
              {marks[i] === 2 ? <DuckMark /> : marks[i] === 1 ? <span className="lily-x">×</span> : null}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap gap-2 mt-3">
          <button className="btn btn-sm" onClick={hint} disabled={won}><Lightbulb size={14} /> Hint</button>
          <button className="btn btn-sm" onClick={() => setMarks(Object.fromEntries(Object.entries(marks).filter(([, v]) => v === 2)))} disabled={won}><Eraser size={14} /> Clear ×s</button>
          <button className="btn btn-sm btn-ghost" onClick={() => { setMarks({}); }} disabled={won}><RotateCcw size={14} /> Start over</button>
        </div>
      </section>
      <aside className="panel p-4" style={{ fontSize: "0.875rem" }}>
        <h2 className="h2">How to play</h2>
        <p>Put one duck in every <strong>row</strong>, every <strong>column</strong> and every <strong>colored patch</strong>. Ducks can't touch, not even corner to corner.</p>
        <p className="muted">Tap once to mark a square ×, twice for a duck, three times to clear. Every pond has one answer, and you never need to guess.</p>
        <h3 className="h3 mt-4">Today's pond</h3>
        <p style={{ margin: 0 }}>{doneToday ? <>Solved in <strong>{fmt(doneToday.secs)}</strong>{doneToday.hints ? ` with ${doneToday.hints} hint${doneToday.hints > 1 ? "s" : ""}` : ""}.</> : "Not solved yet. A new one every day."}</p>
        <p className="muted" style={{ marginTop: 4 }}>Streak: {streak} day{streak === 1 ? "" : "s"}</p>
      </aside>
    </div>
  );
}

function DuckMark() {
  return (
    <svg viewBox="0 0 40 40" width="70%" height="70%" aria-hidden="true">
      <ellipse cx="18" cy="26" rx="13" ry="8.5" fill="var(--duck)" stroke="#8a6d1d" strokeWidth="1.4" />
      <circle cx="27" cy="15" r="7" fill="var(--duck)" stroke="#8a6d1d" strokeWidth="1.4" />
      <path d="M33 15 l6 1.6 -6 2.2z" fill="var(--beak)" />
      <circle cx="28.6" cy="13.4" r="1.3" fill="#2E3A33" />
    </svg>
  );
}

/* ------------------------------------------------------------------ Pour */

/** One glass jar: liquid in runs of color, a rippling surface, and a duck stopper once it's full of one color. */
const Jar = forwardRef(function Jar({ t, hide, up, shake, style, splash, slosh, onClick, n }, ref) {
  const segs = [];
  t.forEach((c, k) => {
    const hidden = k < hide;
    const last = segs[segs.length - 1];
    if (last && !hidden && !last.hidden && last.c === c) last.len++;
    else segs.push({ c, start: k, len: 1, hidden });
  });
  const done = full(t);
  return (
    <button ref={ref} className={`jar${up ? " is-up" : ""}${shake ? " is-shake" : ""}${done ? " is-full" : ""}${slosh ? " is-slosh" : ""}`} style={style} onClick={onClick}
      aria-label={`Jar ${n + 1}: ${t.length ? t.map((c, k) => (k < hide ? "hidden" : `color ${c + 1}`)).join(", ") : "empty"}${done ? ", sorted" : ""}`}>
      <span className="jar-glass">
        {segs.map((g, k) => (
          <span key={g.start} className={`liquid${g.hidden ? " is-hidden" : ""}${k === segs.length - 1 ? " is-top" : ""}`}
            style={{ bottom: `${(g.start / CAP) * 100}%`, height: `${(g.len / CAP) * 100}%`, "--c": g.hidden ? undefined : `var(--jar-${g.c})` }}>
            {g.hidden && Array.from({ length: g.len }, (_, q) => <i key={q}>?</i>)}
          </span>
        ))}
        <span className="jar-shine" />
      </span>
      {done && <DuckCork color={`var(--jar-${t[0]})`} />}
      {splash && <span className="jar-splash" style={{ "--c": `var(--jar-${t[0]})` }}>{Array.from({ length: 6 }, (_, q) => <i key={q} />)}</span>}
    </button>
  );
});

/** A little rubber duck that sits in the neck of a finished jar. */
function DuckCork({ color }) {
  return (
    <span className="duck-cork" aria-hidden="true">
      <svg viewBox="0 0 48 44" width="46" height="42">
        <rect x="11" y="30" width="26" height="12" rx="3" fill="#B98A5A" stroke="#7A5634" strokeWidth="1.2" />
        <path d="M11 34h26" stroke="#7A5634" strokeWidth="1" opacity=".5" />
        <ellipse cx="22" cy="24" rx="14" ry="8.5" fill="var(--duck)" stroke="#8a6d1d" strokeWidth="1.3" />
        <path d="M12 21 q5 -4 10 0" fill="none" stroke="#8a6d1d" strokeWidth="1.1" opacity=".6" />
        <circle cx="31" cy="13" r="7.5" fill="var(--duck)" stroke="#8a6d1d" strokeWidth="1.3" />
        <path d="M37.5 13 l7 1.8 -7 2.6z" fill="var(--beak)" />
        <circle cx="33" cy="11.4" r="1.4" fill="#2E3A33" />
        <circle cx="29.5" cy="15.6" r="1.6" fill={color} opacity=".55" />
      </svg>
    </span>
  );
}


function Pour({ games, saveGames, notify, loaded }) {
  const progress = games.pour || {};
  const best = progress.level || 1;
  const [level, setLevel] = useState(best);
  // once your saved progress loads, start at the furthest level (but don't jump ahead after a win)
  const synced = useRef(false);
  useEffect(() => { if (!synced.current && loaded) { synced.current = true; setLevel(best); } }, [loaded]); // eslint-disable-line react-hooks/exhaustive-deps
  const made = useMemo(() => makeLevel(level), [level]);
  const saveKey = `home:pour:${level}`;

  const fresh = () => ({ jars: made.jars, hide: made.jars.map((t) => (made.hidden ? Math.max(0, t.length - 1) : 0)), moves: 0 });
  const [state, setState] = useState(fresh);
  const [history, setHistory] = useState([]);
  const [pick, setPick] = useState(null);
  const [shake, setShake] = useState(null);
  const [anim, setAnim] = useState(null); // { from, to, color, dx, dy, tilt, streamX, streamTop, streamH }
  const [corked, setCorked] = useState(null); // jar that just got its stopper, for the splash
  const timer = useRef(null);
  const box = useRef(null);
  const jarEls = useRef([]);
  useEffect(() => { setState(load(saveKey, null) || fresh()); setHistory([]); setPick(null); }, [saveKey]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { keep(saveKey, state); }, [state, saveKey]);
  const won = jarsSolved(state.jars);

  const tap = (i) => {
    if (won || anim) return;
    if (pick == null) { if (state.jars[i].length && !full(state.jars[i])) setPick(i); return; }
    if (pick === i) return setPick(null);
    if (!canPour(state.jars, pick, i)) {
      setShake(i); clearTimeout(timer.current); timer.current = setTimeout(() => setShake(null), 350);
      if (state.jars[i].length && !full(state.jars[i])) setPick(i); else setPick(null);
      return;
    }
    const from = pick, jars = pour(state.jars, from, i);
    // a hidden layer shows once it's on top
    const hide = state.hide.map((h, k) => Math.min(h, Math.max(0, jars[k].length - 1)));
    const next = { jars, hide, moves: state.moves + 1 };
    const prev = state;
    setPick(null);
    // fly the jar over the target, tip it, pour, then put it back
    const b = box.current?.getBoundingClientRect(), A = jarEls.current[from]?.getBoundingClientRect(), B = jarEls.current[i]?.getBoundingClientRect();
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const commit = () => {
      setHistory((h) => [...h, prev]); setState(next);
      if (full(jars[i]) && !full(prev.jars[i])) { setCorked(i); setTimeout(() => setCorked(null), 900); }
    };
    if (!b || !A || !B || reduce) commit();
    else {
      const right = B.left > A.left; // tip toward the target
      const tilt = right ? 70 : -70;
      // put the jar's mouth just above the target: it turns about a point 20% down from its top
      const H = A.height, r = 0.2 * H, th = (tilt * Math.PI) / 180;
      const mouthX = B.left + B.width / 2, mouthY = B.top - 58;
      const dx = mouthX - (A.left + A.width / 2) - Math.sin(th) * r;
      const dy = mouthY - (A.top + r) + Math.cos(th) * r;
      const LAYER = (B.height - 14) / CAP;
      const streamTop = mouthY - b.top;
      const surface = B.bottom - b.top - 6 - prev.jars[i].length * LAYER;
      setAnim({ from, to: i, color: prev.jars[from][prev.jars[from].length - 1], dx, dy, tilt, streamX: mouthX - b.left, streamTop, streamH: Math.max(10, surface - streamTop), phase: "move" });
      setTimeout(() => { setAnim((x) => x && { ...x, phase: "pour" }); commit(); }, 280);
      setTimeout(() => setAnim((x) => x && { ...x, phase: "back" }), 820);
      setTimeout(() => setAnim(null), 1080);
    }
    if (jarsSolved(jars)) {
      const b = { ...(progress.best || {}) };
      if (!b[level] || next.moves < b[level]) b[level] = next.moves;
      saveGames({ pour: { level: Math.max(best, level + 1), best: b } }, `Level ${level} done in ${next.moves} moves.`);
    }
  };
  const undo = () => { if (!history.length) return; setState(history[history.length - 1]); setHistory(history.slice(0, -1)); setPick(null); };
  const restart = () => { setState(fresh()); setHistory([]); setPick(null); };
  const stuck = !won && !state.jars.some((_, a) => state.jars.some((__, b) => canPour(state.jars, a, b)));

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_18rem] items-start">
      <section className="panel p-4">
        <div className="flex flex-wrap items-center gap-2 mb-4">
          <strong>Level {level}</strong>
          <span className="muted" style={{ fontSize: "0.875rem" }}>{made.colors} colors{made.hidden ? " · hidden layers" : ""} · {state.moves} moves</span>
          <span className="ml-auto flex gap-2">
            <button className="btn btn-sm" onClick={undo} disabled={!history.length || won}><Undo2 size={14} /> Undo</button>
            <button className="btn btn-sm" onClick={restart}><RotateCcw size={14} /> Restart</button>
          </span>
        </div>
        <div className={`jars${won ? " is-won" : ""}`} ref={box}>
          {state.jars.map((t, i) => {
            const flying = anim && anim.from === i && anim.phase !== "back" ? { transform: `translate(${anim.dx}px, ${anim.dy}px) rotate(${anim.phase === "pour" ? anim.tilt : anim.tilt * 0.35}deg)`, zIndex: 5 } : undefined;
            return (
              <Jar key={i} t={t} hide={state.hide[i]} up={pick === i} shake={shake === i} style={flying} splash={corked === i} slosh={anim?.to === i && anim.phase === "pour"}
                ref={(el) => { jarEls.current[i] = el; }} onClick={() => tap(i)} n={i} />
            );
          })}
          {anim?.phase === "pour" && <span className="pour-stream" style={{ left: anim.streamX, top: anim.streamTop, height: anim.streamH, background: `var(--jar-${anim.color})` }} />}
        </div>
        {won && (
          <div className="callout mt-4" style={{ alignItems: "center" }}>
            <span style={{ flex: 1 }}><strong>Sorted!</strong> {state.moves} moves{progress.best?.[level] && progress.best[level] < state.moves ? ` (your best: ${progress.best[level]})` : ""}.</span>
            <button className="btn btn-primary btn-sm" onClick={() => setLevel(level + 1)}>Level {level + 1} <ArrowRight size={14} /></button>
          </div>
        )}
        {stuck && <div className="callout mt-4"><span>No moves left. Undo a few, or restart.</span></div>}
      </section>
      <aside className="panel p-4" style={{ fontSize: "0.875rem" }}>
        <h2 className="h2">How to play</h2>
        <p>Tap a jar, then tap where to pour. You can pour onto the same color, or into an empty jar, as much as fits. Sort every color into its own full jar.</p>
        <p className="muted">Every third level hides the layers under the top one until you uncover them. Every level is checked to be solvable.</p>
        <h3 className="h3 mt-4">Levels</h3>
        <div className="flex flex-wrap gap-1">
          {Array.from({ length: best }, (_, k) => k + 1).slice(-24).map((l) => (
            <button key={l} className="btn btn-sm" aria-pressed={l === level} style={l === level ? { background: "var(--accent-soft)" } : undefined} onClick={() => setLevel(l)}
              title={progress.best?.[l] ? `Best: ${progress.best[l]} moves` : "Not done yet"}>{l}</button>
          ))}
        </div>
      </aside>
    </div>
  );
}
