import { useEffect, useMemo, useRef, useState } from "react";
import { Trash2 } from "lucide-react";
import { Modal } from "./ui";
import { tid } from "./util";

/**
 * A day view like Google Calendar.
 * Mouse: click an empty spot to add an hour, or drag to pick the length. Drag a block to move it,
 * drag its bottom edge to resize, click it to edit.
 * Touch: tap to add or edit; press and hold, then drag, to move, resize or draw a block.
 * Saved on the day as slots: [{ id, title, start, end, color }] with start/end in minutes after midnight.
 */
const HOUR_PX = 48;
const SNAP = 15;
const HOLD_MS = 380;
export const COLORS = [
  { key: "accent", label: "Sage" }, { key: "duck", label: "Yellow" }, { key: "info", label: "Teal" },
  { key: "lab", label: "Lavender" }, { key: "bad", label: "Red" },
];

const pad = (n) => String(n).padStart(2, "0");
const toHHMM = (m) => `${pad(Math.floor(m / 60) % 24)}:${pad(m % 60)}`;
const fromHHMM = (s) => { const m = /^(\d{1,2}):(\d{2})/.exec(s || ""); return m ? Number(m[1]) * 60 + Number(m[2]) : null; };
const label = (m) => { const h = Math.floor(m / 60) % 24; const mm = m % 60; return `${((h + 11) % 12) + 1}${mm ? `:${pad(mm)}` : ""}${h < 12 ? "am" : "pm"}`; };
const hourName = (h) => (h === 12 ? "12 PM" : h === 0 || h === 24 ? "12 AM" : h > 12 ? `${h - 12} PM` : `${h} AM`);
const snap = (m) => Math.round(m / SNAP) * SNAP;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

/** "7:30 PM" / "19:00" / "9am" -> minutes after midnight, or null. */
export function minutesOf(t) {
  const m = String(t || "").trim().toLowerCase().match(/^(\d{1,2})(?::(\d{2}))?\s*(am|pm|a|p)?/);
  if (!m) return null;
  let h = Number(m[1]);
  if (h > 23) return null;
  if (m[3]?.startsWith("p") && h < 12) h += 12;
  if (m[3]?.startsWith("a") && h === 12) h = 0;
  return h * 60 + Number(m[2] || 0);
}

/** A day's schedule blocks (older days saved one line per hour; those become hour-long blocks). */
export const daySlots = (day) => (Array.isArray(day.slots) ? day.slots : fromBlocks(day.blocks));

/** The old one-line-per-hour schedule, as blocks. */
const fromBlocks = (blocks = {}) => Object.entries(blocks).filter(([, t]) => String(t || "").trim())
  .map(([h, t]) => ({ id: `h${h}`, title: String(t).trim(), start: Number(h) * 60, end: Number(h) * 60 + 60, color: "accent" }));

/** Side by side columns for blocks that overlap, like Google Calendar. */
function layout(items) {
  const sorted = [...items].sort((a, b) => a.start - b.start || b.end - a.end);
  const out = [];
  let cluster = [], cols = [], clusterEnd = -1;
  const flush = () => { cluster.forEach((x) => { x.cols = cols.length; }); out.push(...cluster); cluster = []; cols = []; };
  sorted.forEach((it) => {
    if (it.start >= clusterEnd && cluster.length) flush();
    let c = cols.findIndex((end) => end <= it.start);
    if (c === -1) { c = cols.length; cols.push(it.end); } else cols[c] = it.end;
    cluster.push({ ...it, col: c });
    clusterEnd = Math.max(clusterEnd, it.end);
  });
  flush();
  return out;
}

export default function DaySchedule({ day, saveDay, fixed = [], isToday, tasks = [], onTaskTime, onTaskUnschedule, onTaskRename }) {
  const slots = useMemo(() => daySlots(day), [day.slots, day.blocks]); // eslint-disable-line react-hooks/exhaustive-deps
  const saveSlots = (next) => saveDay({ slots: next });
  const [preview, setPreview] = useState(null); // { id, start, end } while dragging
  const [editing, setEditing] = useState(null); // a slot (new ones have isNew)
  const gridRef = useRef(null);
  const [now, setNow] = useState(() => { const d = new Date(); return d.getHours() * 60 + d.getMinutes(); });
  useEffect(() => {
    const t = setInterval(() => { const d = new Date(); setNow(d.getHours() * 60 + d.getMinutes()); }, 60000);
    return () => clearInterval(t);
  }, []);

  const all = [...slots, ...fixed, ...tasks];
  const firstH = Math.min(7, ...all.map((x) => Math.floor(x.start / 60)));
  const lastH = Math.max(22, ...all.map((x) => Math.ceil(x.end / 60)));
  const top0 = firstH * 60;
  const y = (m) => ((m - top0) / 60) * HOUR_PX;
  const minAt = (clientY) => top0 + ((clientY - gridRef.current.getBoundingClientRect().top) / HOUR_PX) * 60;

  // Scroll so the current hour (or the first thing planned) is in view when the card is a scroll box.
  useEffect(() => {
    const box = gridRef.current?.parentElement;
    if (!box || box.scrollHeight <= box.clientHeight) return;
    const focus = isToday ? now - 60 : Math.min(...slots.map((s) => s.start), 8 * 60);
    box.scrollTop = Math.max(0, y(focus));
  }, [day.date]); // eslint-disable-line react-hooks/exhaustive-deps

  const openNew = (start, end) => setEditing({ id: tid(), title: "", start, end, color: "accent", isNew: true });

  const position = (p, clientY) => {
    const m = minAt(clientY);
    let pv;
    if (p.kind === "create") {
      const a = Math.floor(p.m0 / SNAP) * SNAP;
      const b = clamp(snap(m), 0, 24 * 60);
      pv = { id: "new", start: Math.min(a, b), end: Math.max(a + SNAP, b) };
    } else if (p.kind === "move") {
      const dur = p.slot.end - p.slot.start;
      const start = clamp(snap(m - (p.m0 - p.slot.start)), 0, 24 * 60 - dur);
      pv = { id: p.slot.id, start, end: start + dur };
    } else {
      pv = { id: p.slot.id, start: p.slot.start, end: clamp(snap(m), p.slot.start + SNAP, 24 * 60) };
    }
    p.pv = pv;
    setPreview(pv);
  };

  const onDown = (e, kind, slot) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    e.stopPropagation();
    const p = { kind, slot, x: e.clientX, y: e.clientY, lastY: e.clientY, mouse: e.pointerType === "mouse", m0: minAt(e.clientY), active: false, done: false };
    const cleanup = () => {
      clearTimeout(p.timer);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", cancel);
      window.removeEventListener("touchmove", stopScroll);
    };
    const start = () => { p.active = true; position(p, p.lastY); };
    const move = (ev) => {
      p.lastY = ev.clientY;
      const dist = Math.hypot(ev.clientX - p.x, ev.clientY - p.y);
      if (!p.active) {
        if (p.mouse && dist > 4) start();
        else if (!p.mouse && dist > 8) { cancel(); return; } // a scroll, not a press
        else return;
      }
      if (ev.cancelable) ev.preventDefault();
      position(p, ev.clientY);
    };
    const stopScroll = (ev) => { if (p.active && ev.cancelable) ev.preventDefault(); };
    const up = () => {
      if (p.done) return;
      p.done = true; cleanup();
      const pv = p.pv;
      if (p.active && pv) {
        if (kind === "create") openNew(pv.start, pv.end);
        else {
          if (pv.start !== slot.start || pv.end !== slot.end) {
            if (slot.task) onTaskTime?.(slot.id, pv.start, pv.end);
            else saveSlots(slots.map((x) => (x.id === slot.id ? { ...x, start: pv.start, end: pv.end } : x)));
          }
          setPreview(null);
        }
      } else if (p.active) setPreview(null);
      else if (kind === "create") {
        const s = clamp(Math.floor(p.m0 / 30) * 30, 0, 23 * 60);
        openNew(s, s + 60);
      } else setEditing(slot);
    };
    const cancel = () => { if (p.done) return; p.done = true; cleanup(); setPreview(null); };
    if (p.mouse) e.preventDefault();
    else p.timer = setTimeout(() => { if (!p.done) { navigator.vibrate?.(12); start(); } }, HOLD_MS);
    window.addEventListener("pointermove", move, { passive: false });
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", cancel);
    window.addEventListener("touchmove", stopScroll, { passive: false });
  };

  const taskBlocks = tasks.map((t) => ({ ...t, task: true }));
  const findBlock = (id) => slots.find((x) => x.id === id) || taskBlocks.find((x) => x.id === id);
  const shownSlots = [...slots, ...taskBlocks].map((x) => (preview && preview.id === x.id ? { ...x, ...preview } : x));
  const ghost = preview?.id === "new" ? [{ id: "new", title: "", start: preview.start, end: preview.end, color: "accent", ghost: true }]
    : editing?.isNew ? [{ ...editing, ghost: true }] : [];
  const placed = layout([...shownSlots, ...ghost, ...fixed.map((f) => ({ ...f, fixed: true }))]);

  const save = (s) => {
    const { isNew, ...slot } = s;
    if (slot.task) {
      if (slot.start !== editing.start || slot.end !== editing.end) onTaskTime?.(slot.id, slot.start, slot.end);
      if (!slot.linked && slot.title.trim() && slot.title.trim() !== editing.title) onTaskRename?.(slot.id, slot.title.trim());
      setEditing(null); return;
    }
    if (!slot.title.trim()) { setEditing(null); setPreview(null); return; }
    saveSlots(isNew ? [...slots, { ...slot, title: slot.title.trim() }] : slots.map((x) => (x.id === slot.id ? { ...slot, title: slot.title.trim() } : x)));
    setEditing(null); setPreview(null);
  };
  const remove = (s) => { if (s.task) onTaskUnschedule?.(s.id); else saveSlots(slots.filter((x) => x.id !== s.id)); setEditing(null); };

  const hours = Array.from({ length: lastH - firstH }, (_, i) => firstH + i);
  return (
    <>
      <div className="cal-day">
        <div className="cal-gutter" style={{ height: hours.length * HOUR_PX }}>
          {hours.map((h) => <span key={h} style={{ top: y(h * 60) }}>{h === firstH ? "" : hourName(h)}</span>)}
        </div>
        <div ref={gridRef} className="cal-grid" style={{ height: hours.length * HOUR_PX, backgroundSize: `100% ${HOUR_PX}px` }}
          onPointerDown={(e) => onDown(e, "create")} role="application" aria-label="Day schedule. Click an empty time to add something.">
          {placed.map((b) => {
            const h = Math.max(y(b.end) - y(b.start), 14);
            const style = { top: y(b.start), height: h - 2, left: `calc(${(b.col / b.cols) * 100}% + 2px)`, width: `calc(${100 / b.cols}% - 4px)` };
            const short = h < 34;
            if (b.fixed) {
              return (
                <button key={b.id} className={`cal-block cal-fixed tone-${b.tone || "accent"}`} style={style} onPointerDown={(e) => e.stopPropagation()}
                  onClick={b.onOpen} title={`${b.title} (from ${b.from}). Open it there to change it.`}>
                  <span className="cal-title">{b.title}</span>{!short && <span className="cal-time">{label(b.start)} · {b.from}</span>}
                </button>
              );
            }
            return (
              <div key={b.id} className={`cal-block tone-${b.color || "accent"}${b.task ? " cal-task" : ""}${b.done ? " cal-done" : ""}${b.ghost ? " cal-ghost" : ""}${preview?.id === b.id ? " cal-dragging" : ""}`} style={style}
                onPointerDown={b.ghost ? (e) => e.stopPropagation() : (e) => onDown(e, "move", findBlock(b.id))}
                role="button" tabIndex={b.ghost ? -1 : 0} aria-label={`${b.title || "New"}, ${label(b.start)} to ${label(b.end)}. Press Enter to edit.`}
                onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setEditing(findBlock(b.id)); } }}>
                <span className="cal-title">{b.task && <span aria-hidden="true">{b.done ? "☑ " : "☐ "}</span>}{b.title || (b.ghost ? "(new)" : "")}{short && <span className="cal-time"> {label(b.start)}</span>}</span>
                {!short && <span className="cal-time">{label(b.start)} – {label(b.end)}</span>}
                {!b.ghost && <span className="cal-resize" aria-hidden="true" onPointerDown={(e) => onDown(e, "resize", findBlock(b.id))} />}
              </div>
            );
          })}
          {isToday && now >= top0 && now <= lastH * 60 && <div className="cal-now" style={{ top: y(now) }} aria-hidden="true" />}
        </div>
      </div>
      <p className="muted" style={{ margin: 0, padding: "6px 12px 10px", fontSize: "0.75rem" }}>
        Click or tap a time to add. Drag to move, drag the bottom edge to resize. On a phone, press and hold first.
      </p>
      {editing && <SlotEditor slot={editing} onSave={save} onDelete={editing.isNew ? null : () => remove(editing)} onClose={() => { setEditing(null); setPreview(null); }} />}
    </>
  );
}

function SlotEditor({ slot, onSave, onDelete, onClose }) {
  const [s, setS] = useState(slot);
  const set = (patch) => setS((x) => ({ ...x, ...patch }));
  const setStart = (v) => { const m = fromHHMM(v); if (m == null) return; const dur = s.end - s.start; set({ start: m, end: Math.min(m + dur, 24 * 60) }); };
  const setEnd = (v) => { const m = fromHHMM(v); if (m == null) return; set({ end: m <= s.start ? Math.min(s.start + SNAP, 24 * 60) : m }); };
  return (
    <Modal title={slot.isNew ? "Add to schedule" : slot.task ? "From today's list" : "Edit"} onClose={onClose} width={420}>
      <form className="grid gap-3" onSubmit={(e) => { e.preventDefault(); onSave(s); }}>
        <input className="inp" autoFocus={!slot.linked} readOnly={slot.linked} placeholder="What are you doing?" value={s.title} onChange={(e) => set({ title: e.target.value })} aria-label="Title" />
        {slot.task && <p className="muted" style={{ margin: "-4px 0 0", fontSize: "0.8125rem" }}>This is on your list for the day. Changing the time here changes it there too.</p>}
        <div className="flex items-center gap-2 flex-wrap">
          <input className="inp" type="time" step={SNAP * 60} value={toHHMM(s.start)} onChange={(e) => setStart(e.target.value)} aria-label="Starts" style={{ width: "8.5rem" }} />
          <span className="muted">to</span>
          <input className="inp" type="time" step={SNAP * 60} value={toHHMM(s.end === 24 * 60 ? 24 * 60 - 1 : s.end)} onChange={(e) => setEnd(e.target.value)} aria-label="Ends" style={{ width: "8.5rem" }} />
        </div>
        {!slot.task && <div className="flex items-center gap-2" role="radiogroup" aria-label="Color">
          {COLORS.map((c) => (
            <button key={c.key} type="button" role="radio" aria-checked={s.color === c.key} aria-label={c.label} title={c.label}
              className={`swatch tone-${c.key}`} onClick={() => set({ color: c.key })} />
          ))}
        </div>}
        <div className="flex items-center justify-between gap-2 mt-1">
          {onDelete ? <button type="button" className="btn btn-ghost" style={{ color: "var(--bad)" }} onClick={onDelete}><Trash2 size={14} /> {slot.task ? "Take off schedule" : "Delete"}</button> : <span />}
          <span className="flex gap-2">
            <button type="button" className="btn" onClick={onClose}>Cancel</button>
            <button type="submit" className="btn btn-primary" disabled={!s.title.trim()}>Save</button>
          </span>
        </div>
      </form>
    </Modal>
  );
}
