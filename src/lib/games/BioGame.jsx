import { useEffect, useMemo, useRef, useState } from "react";
import { Lightbulb, RotateCcw, ArrowRight, Check, X } from "lucide-react";
import { Seg } from "../ui";
import { addDays, todayISO } from "../util";
import { PATHWAYS, pathwayFor, bankFor, quizFor, QUESTIONS } from "./bio";

const fmt = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const keep = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* full or private */ } };

/** Days in a row with both of the day's bio puzzles done. */
export function bioStreak(bio = {}) {
  const done = (d) => bio[d]?.path && bio[d]?.quiz;
  let d = todayISO();
  if (!done(d)) d = addDays(d, -1);
  let n = 0;
  while (done(d)) { n++; d = addDays(d, -1); }
  return n;
}

export default function BioGame({ games, saveGames, notify }) {
  const [part, setPartState] = useState(() => localStorage.getItem("home:bioPart") || "path");
  const setPart = (v) => { setPartState(v); localStorage.setItem("home:bioPart", v); };
  const today = todayISO();
  const bio = games.bio || {};
  const record = (patch, msg) => saveGames({ bio: { ...bio, [today]: { ...(bio[today] || {}), ...patch } } }, msg);
  const streak = bioStreak(bio);
  return (
    <>
      <div className="flex flex-wrap items-center gap-3 mb-3">
        <Seg label="Bio puzzle" value={part} onChange={setPart} options={[{ value: "path", label: `Pathway${bio[today]?.path ? " ✓" : ""}` }, { value: "quiz", label: `Quiz${bio[today]?.quiz ? " ✓" : ""}` }]} />
        <span className="muted" style={{ fontSize: "0.875rem" }}>Streak: {streak} day{streak === 1 ? "" : "s"} with both done</span>
      </div>
      {part === "path"
        ? <PathwayPuzzle bio={bio} record={record} notify={notify} />
        : <Quiz games={games} saveGames={saveGames} bio={bio} record={record} />}
    </>
  );
}

/* ------------------------------------------------------------------ Pathway */

const W = 600;
const boxW = (n) => n.w || (n.given ? 150 : 112);
const BOX_H = 34;

function PathwayPuzzle({ bio, record, notify }) {
  const today = todayISO();
  const daily = pathwayFor(today);
  const [pick, setPick] = useState(null); // practice pathway id, or null for today's
  const p = PATHWAYS.find((x) => x.id === pick) || daily;
  const isDaily = p.id === daily.id && !pick;
  const saveKey = `home:bio:path:${isDaily ? today : `practice-${p.id}`}`;
  const bank = useMemo(() => bankFor(p, isDaily ? today : "practice"), [p, isDaily, today]);
  const slots = p.nodes.filter((n) => !n.given);

  const fresh = () => ({ placed: {}, mistakes: 0, hints: 0, secs: 0 });
  const [st, setSt] = useState(fresh);
  const [sel, setSel] = useState(null); // chip label picked by tapping
  const [drag, setDrag] = useState(null); // { label, x, y, moved }
  const [flash, setFlash] = useState(null); // { id, ok }
  const [info, setInfo] = useState(null); // node whose fact is showing
  useEffect(() => {
    const saved = load(saveKey, null);
    const doneBefore = isDaily && bio[today]?.path;
    setSt(saved || (doneBefore ? { placed: Object.fromEntries(slots.map((n) => [n.id, true])), mistakes: bio[today].path.mistakes, hints: 0, secs: bio[today].path.secs } : fresh()));
    setSel(null); setInfo(null);
  }, [saveKey]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { keep(saveKey, st); }, [st, saveKey]);
  const done = slots.every((n) => st.placed[n.id]);
  useEffect(() => {
    if (done) return;
    const t = setInterval(() => setSt((x) => ({ ...x, secs: x.secs + 1 })), 1000);
    return () => clearInterval(t);
  }, [done, saveKey]);

  const left = bank.filter((label) => !slots.some((n) => n.label === label && st.placed[n.id]));
  const blink = (id, ok) => { setFlash({ id, ok }); setTimeout(() => setFlash(null), 600); };
  const place = (label, nodeId) => {
    const n = p.nodes.find((x) => x.id === nodeId);
    if (!n || n.given || st.placed[n.id]) return;
    if (n.label === label) {
      const next = { ...st, placed: { ...st.placed, [n.id]: true } };
      setSt(next); setSel(null); setInfo(n); blink(n.id, true);
      if (slots.every((x) => next.placed[x.id]) && isDaily) record({ path: { id: p.id, mistakes: next.mistakes, hints: next.hints, secs: next.secs } }, `${p.name} rebuilt with ${next.mistakes} mistake${next.mistakes === 1 ? "" : "s"}.`);
    } else {
      setSt({ ...st, mistakes: st.mistakes + 1 }); blink(n.id, false);
    }
  };
  const hint = () => {
    // place one gene that's still missing, preferring ones next to placed or given nodes
    const known = new Set(p.nodes.filter((n) => n.given || st.placed[n.id]).map((n) => n.id));
    const touching = slots.filter((n) => !st.placed[n.id] && p.edges.some(([a, b]) => (a === n.id && known.has(b)) || (b === n.id && known.has(a))));
    const n = touching[0] || slots.find((x) => !st.placed[x.id]);
    if (!n) return;
    const next = { ...st, hints: st.hints + 1, placed: { ...st.placed, [n.id]: true } };
    setSt(next); setInfo(n); blink(n.id, true);
    if (slots.every((x) => next.placed[x.id]) && isDaily) record({ path: { id: p.id, mistakes: next.mistakes, hints: next.hints, secs: next.secs } });
  };

  // dragging: a chip follows the pointer; dropping on a box tries it there
  const down = (label) => (e) => {
    if (done) return;
    e.preventDefault();
    setDrag({ label, x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, moved: false });
  };
  useEffect(() => {
    if (!drag) return;
    const move = (e) => setDrag((d) => d && { ...d, x: e.clientX, y: e.clientY, moved: d.moved || Math.hypot(e.clientX - d.sx, e.clientY - d.sy) > 6 });
    const up = (e) => {
      setDrag((d) => {
        if (!d) return null;
        if (!d.moved) { setSel((s) => (s === d.label ? null : d.label)); return null; }
        const el = document.elementFromPoint(e.clientX, e.clientY)?.closest("[data-slot]");
        if (el) place(d.label, el.dataset.slot);
        return null;
      });
    };
    window.addEventListener("pointermove", move); window.addEventListener("pointerup", up);
    return () => { window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); };
  }); // re-bound each render so place() sees the latest state

  const nodeOf = (id) => p.nodes.find((n) => n.id === id);
  const groupOf = (id) => (p.groups || []).find((g) => g.id === id);
  const boxOf = (id) => {
    const n = nodeOf(id);
    if (n) return { x: n.x, y: n.y, hw: boxW(n) / 2, hh: BOX_H / 2 };
    const g = groupOf(id);
    const ns = g.nodes.map(nodeOf);
    const x1 = Math.min(...ns.map((m) => m.x - boxW(m) / 2)) - 10, x2 = Math.max(...ns.map((m) => m.x + boxW(m) / 2)) + 10;
    const y1 = Math.min(...ns.map((m) => m.y)) - BOX_H / 2 - 16, y2 = Math.max(...ns.map((m) => m.y)) + BOX_H / 2 + 8;
    return { x: (x1 + x2) / 2, y: (y1 + y2) / 2, hw: (x2 - x1) / 2, hh: (y2 - y1) / 2, x1, x2, y1, y2 };
  };
  // where the line from a box's center toward (tx, ty) leaves the box
  const edgePoint = (b, tx, ty, pad) => {
    const dx = tx - b.x, dy = ty - b.y;
    const s = Math.min((b.hw + pad) / Math.abs(dx || 1e-9), (b.hh + pad) / Math.abs(dy || 1e-9));
    return [b.x + dx * s, b.y + dy * s];
  };

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_18rem] items-start">
      <section className="panel p-4">
        <div className="flex flex-wrap items-center gap-2 mb-2">
          <strong>{isDaily ? "Today: " : ""}{p.name}</strong>
          <span className="muted" style={{ fontSize: "0.875rem" }}>{fmt(st.secs)} · {st.mistakes} mistake{st.mistakes === 1 ? "" : "s"}{st.hints ? ` · ${st.hints} hint${st.hints > 1 ? "s" : ""}` : ""}</span>
          <span className="ml-auto flex gap-2">
            <button className="btn btn-sm" onClick={hint} disabled={done}><Lightbulb size={14} /> Hint</button>
            <button className="btn btn-sm" onClick={() => { setSt(fresh()); setInfo(null); }}><RotateCcw size={14} /> Start over</button>
          </span>
        </div>
        <p className="muted" style={{ fontSize: "0.875rem", margin: "0 0 10px" }}>{p.blurb}</p>

        <div className="path-scroll">
          <div className="path-board" style={{ aspectRatio: `${W} / ${p.h}` }}>
            <svg viewBox={`0 0 ${W} ${p.h}`} preserveAspectRatio="none" className="path-svg" aria-hidden="true">
              <defs>
                <marker id="arr" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="currentColor" /></marker>
              </defs>
              {p.membrane && <g className="path-membrane"><rect x="0" y={p.membrane - 9} width={W} height="18" /><line x1="0" x2={W} y1={p.membrane - 9} y2={p.membrane - 9} /><line x1="0" x2={W} y1={p.membrane + 9} y2={p.membrane + 9} /></g>}
              {p.nucleus && <rect className="path-nucleus" x="20" y={p.nucleus} width={W - 40} height={p.h - p.nucleus + 30} rx="28" />}
              {(p.groups || []).map((g) => { const b = boxOf(g.id); return <g key={g.id}><rect className="path-group" x={b.x1} y={b.y1} width={b.x2 - b.x1} height={b.y2 - b.y1} rx="10" /><text className="path-group-label" x={b.x1 + 8} y={b.y1 + 11}>{g.label}</text></g>; })}
              {p.edges.map(([a, b, type], i) => {
                const A = boxOf(a), B = boxOf(b);
                const [x1, y1] = edgePoint(A, B.x, B.y, 2);
                const [x2, y2] = edgePoint(B, A.x, A.y, type === "inh" ? 4 : 3);
                const ang = Math.atan2(y2 - y1, x2 - x1), px = -Math.sin(ang) * 8, py = Math.cos(ang) * 8;
                return (
                  <g key={i} className={`path-edge${type === "inh" ? " is-inh" : ""}`}>
                    <line x1={x1} y1={y1} x2={x2} y2={y2} markerEnd={type === "inh" ? undefined : "url(#arr)"} />
                    {type === "inh" && <line x1={x2 - px} y1={y2 - py} x2={x2 + px} y2={y2 + py} strokeWidth="3" />}
                  </g>
                );
              })}
            </svg>
            {p.nucleus && <span className="path-zone" style={{ top: `${((p.nucleus + 6) / p.h) * 100}%` }}>Nucleus</span>}
            {p.membrane && <span className="path-zone" style={{ top: `${((p.membrane + 12) / p.h) * 100}%` }}>Cytoplasm</span>}
            {p.nodes.map((n) => {
              const filled = n.given || st.placed[n.id];
              const fl = flash?.id === n.id ? (flash.ok ? " is-right" : " is-wrong") : "";
              return (
                <button key={n.id} data-slot={n.id} className={`path-node${n.given ? " is-given" : filled ? " is-filled" : " is-slot"}${sel && !filled ? " is-target" : ""}${info?.id === n.id ? " is-info" : ""}${fl}`}
                  style={{ left: `${(n.x / W) * 100}%`, top: `${(n.y / p.h) * 100}%`, width: `${(boxW(n) / W) * 100}%` }}
                  onClick={() => (filled ? !n.given && setInfo(n) : sel && place(sel, n.id))}
                  aria-label={filled ? n.label : `Empty spot${sel ? `: place ${sel} here` : ""}`}>
                  {filled ? n.label : "?"}
                </button>
              );
            })}
          </div>
        </div>

        {done ? (
          <div className="callout mt-3" style={{ alignItems: "center" }}>
            <span style={{ flex: 1 }}><strong>Pathway complete!</strong> {fmt(st.secs)}, {st.mistakes} mistake{st.mistakes === 1 ? "" : "s"}{st.hints ? `, ${st.hints} hint${st.hints > 1 ? "s" : ""}` : ""}. Tap any gene to review it.</span>
          </div>
        ) : (
          <div className="chip-bank mt-3" aria-label="Genes to place">
            {left.map((label) => (
              <button key={label} className={`gene-chip${sel === label ? " is-sel" : ""}${drag?.label === label && drag.moved ? " is-dragging" : ""}`} onPointerDown={down(label)}
                onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), setSel(sel === label ? null : label))}>{label}</button>
            ))}
          </div>
        )}
        {drag?.moved && <span className="gene-chip is-ghost" style={{ left: drag.x, top: drag.y }}>{drag.label}</span>}
      </section>

      <aside className="panel p-4" style={{ fontSize: "0.875rem" }}>
        {info ? (
          <>
            <h2 className="h2">{info.label}</h2>
            <p style={{ marginTop: 6 }}>{info.fact}</p>
          </>
        ) : (
          <>
            <h2 className="h2">How to play</h2>
            <p>Drag each gene into its box, or tap a gene and then tap a box. Arrows mean activates; a flat bar means inhibits. Some genes are decoys that don't belong.</p>
            <p className="muted">Each gene you place shows what it does and how it's targeted in the clinic. A new pathway each day.</p>
          </>
        )}
        <h3 className="h3 mt-4">Practice any pathway</h3>
        <div className="flex flex-wrap gap-1">
          {PATHWAYS.map((x) => (
            <button key={x.id} className="btn btn-sm" aria-pressed={x.id === p.id} style={x.id === p.id ? { background: "var(--accent-soft)" } : undefined}
              onClick={() => setPick(x.id === daily.id ? null : x.id)}>{x.id === daily.id ? `${x.name} (today)` : x.name}</button>
          ))}
        </div>
      </aside>
    </div>
  );
}

/* ------------------------------------------------------------------ Quiz */

function Quiz({ games, saveGames, bio, record }) {
  const today = todayISO();
  const missed = games.bioMissed || [];
  // fix today's set once, so answering doesn't reshuffle it
  const [qs] = useState(() => load(`home:bio:quizset:${today}`, null) || quizFor(today, missed));
  useEffect(() => { keep(`home:bio:quizset:${today}`, qs); }, [qs, today]);
  const saveKey = `home:bio:quiz:${today}`;
  const [answers, setAnswers] = useState(() => load(saveKey, {}));
  useEffect(() => { keep(saveKey, answers); }, [answers, saveKey]);
  const [i, setI] = useState(() => Math.min(Object.keys(load(saveKey, {})).length, qs.length - 1));
  const q = qs[i];
  const chosen = answers[q.id];
  const finished = qs.every((x) => answers[x.id] != null);
  const right = qs.filter((x) => answers[x.id] === x.a).length;

  const answer = (k) => {
    if (chosen != null) return;
    const next = { ...answers, [q.id]: k };
    setAnswers(next);
    // keep a list of what you got wrong so it comes back; drop it once you get it right
    const wrong = k !== q.a;
    const m = wrong ? [...new Set([...missed, q.id])] : missed.filter((x) => x !== q.id);
    if (qs.every((x) => next[x.id] != null)) {
      const r = qs.filter((x) => next[x.id] === x.a).length;
      saveGames({ bioMissed: m, bio: { ...bio, [today]: { ...(bio[today] || {}), quiz: { right: r, of: qs.length } } } }, `Quiz: ${r} of ${qs.length}.`);
    } else if (m.join() !== missed.join()) saveGames({ bioMissed: m });
  };

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_18rem] items-start">
      <section className="panel p-4">
        <div className="flex flex-wrap items-center gap-2 mb-3">
          <strong>Question {i + 1} of {qs.length}</strong>
          <span className="muted" style={{ fontSize: "0.8125rem" }}>{q.t}{q.again ? " · you missed this before" : ""}</span>
          <span className="ml-auto quiz-dots">{qs.map((x, k) => <button key={x.id} className={`quiz-dot${answers[x.id] == null ? "" : answers[x.id] === x.a ? " is-right" : " is-wrong"}${k === i ? " is-here" : ""}`} onClick={() => setI(k)} aria-label={`Question ${k + 1}`} />)}</span>
        </div>
        <p className="quiz-q">{q.q}</p>
        <div className="quiz-opts">
          {q.o.map((o, k) => {
            const state = chosen == null ? "" : k === q.a ? " is-right" : k === chosen ? " is-wrong" : " is-dim";
            return <button key={k} className={`quiz-opt${state}`} onClick={() => answer(k)} disabled={chosen != null}>
              <span className="quiz-letter">{"ABCD"[k]}</span><span>{o}</span>{chosen != null && k === q.a && <Check size={16} />}{chosen === k && k !== q.a && <X size={16} />}
            </button>;
          })}
        </div>
        {chosen != null && (
          <div className="callout mt-3" style={{ display: "block" }}>
            <strong>{chosen === q.a ? "Right." : "Not quite."}</strong> {q.e}
          </div>
        )}
        <div className="flex justify-end gap-2 mt-3">
          {chosen != null && i < qs.length - 1 && <button className="btn btn-primary" onClick={() => setI(i + 1)}>Next <ArrowRight size={14} /></button>}
        </div>
        {finished && <div className="callout mt-3"><span><strong>Done for today: {right} of {qs.length}.</strong> {right === qs.length ? "Perfect." : "The ones you missed will come back in a later quiz until you get them right."}</span></div>}
      </section>
      <aside className="panel p-4" style={{ fontSize: "0.875rem" }}>
        <h2 className="h2">Daily quiz</h2>
        <p>Six questions a day across molecular biology, methods, genetics, immunology, cancer, pharmacology and clinical research, with an explanation for each.</p>
        <p className="muted">Questions you miss come back (up to two a day) until you get them right. {missed.length ? `${missed.length} waiting to come back.` : ""}</p>
        <p className="muted">{QUESTIONS.length} questions in the bank.</p>
      </aside>
    </div>
  );
}
