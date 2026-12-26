/*
 * Dates in a note get a dotted underline. Click one to put it on your calendar.
 * Right after you type a real date ("Dec 19 at 3pm"), it asks once whether to add it.
 * The underline is drawn on top of the text (CSS highlights), so nothing is added to what's saved.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { CalendarPlus, Check, X } from "lucide-react";
import { findDates, titleFrom } from "./dates";
import { EVENT_KINDS } from "./calendar";
import { refreshOnClick } from "./gcal";

/** Shell fills this in, so any note can add to the calendar. */
export const calBridge = { add: null, events: [], gcalOn: false };

const SEP = "\u0001"; // between paragraphs, so a date never runs into the next line
const canPaint = typeof CSS !== "undefined" && !!CSS.highlights && typeof Highlight !== "undefined";
const painted = new Map(); // editor -> { todo: Range[], added: Range[] }
function paint() {
  if (!canPaint) return;
  const todo = new Highlight(), added = new Highlight();
  painted.forEach((p) => { p.todo.forEach((r) => todo.add(r)); p.added.forEach((r) => added.add(r)); });
  CSS.highlights.set("note-date", todo);
  CSS.highlights.set("note-date-added", added);
}

const norm = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const onCalendar = (h) => calBridge.events.filter((e) => e.start === h.date);
const isAdded = (h) => onCalendar(h).some((e) => (h.title && norm(e.title) === norm(h.title)) || (h.time && String(e.time || "").startsWith(h.time)));
export const niceDate = (iso) => new Date(`${iso}T12:00`).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
const timeText = (h) => (h.time && h.timeEnd ? `${h.time} – ${h.timeEnd}` : h.time);

function blockOf(n, root) {
  for (let x = n.parentNode; x && x !== root; x = x.parentNode) if (/^(P|LI|H[1-6]|BLOCKQUOTE|DIV)$/.test(x.nodeName)) return x;
  return root;
}

/** All the dates in an editor, each with a live Range over its words. */
function scan(el, fallbackTitle) {
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  let text = "", last = null;
  const map = [];
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const b = blockOf(n, el);
    if (last && b !== last) text += SEP;
    last = b;
    map.push({ node: n, at: text.length });
    text += n.data;
  }
  const pos = (i, end) => {
    for (let k = 0; k < map.length; k++) {
      const { node, at } = map[k];
      if (i >= at && (end ? i <= at + node.data.length : i < at + node.data.length)) return [node, i - at];
    }
    const z = map[map.length - 1];
    return [z.node, z.node.data.length];
  };
  const hits = findDates(text).map((h) => {
    const r = document.createRange();
    r.setStart(...pos(h.start, false));
    r.setEnd(...pos(h.end, true));
    const ls = text.lastIndexOf(SEP, h.start) + 1;
    const le = text.indexOf(SEP, h.end);
    const line = text.slice(ls, le < 0 ? text.length : le);
    const title = titleFrom(line, { start: h.start - ls, end: h.end - ls }, fallbackTitle);
    return { ...h, range: r, title, key: `${h.text.toLowerCase()}|${h.date}` };
  });
  const caretAt = (node, off) => { const m = map.find((x) => x.node === node); return m ? m.at + off : -1; };
  return { hits, caretAt };
}

/**
 * Hooks a note's editor up to the calendar. Returns handlers for the editor and the popup to draw.
 * note: { id, title, private }
 */
export function useDateLinks(ed, note) {
  const [pop, setPop] = useState(null); // { hit, mode: "ask" | "form" }
  const state = useRef({ hits: [], caretAt: () => -1, asked: new Set(), first: true });
  const askTimer = useRef(null), scanTimer = useRef(null);
  const fallback = note.private ? "" : note.title || "";

  const rescan = useCallback(() => {
    const el = ed.current;
    if (!el) return;
    const { hits, caretAt } = scan(el, fallback);
    const st = state.current;
    st.hits = hits; st.caretAt = caretAt;
    if (st.first) { hits.forEach((h) => st.asked.add(h.key)); st.first = false; } // don't ask about dates that were already there
    painted.set(el, { todo: hits.filter((h) => !isAdded(h)).map((h) => h.range), added: hits.filter(isAdded).map((h) => h.range) });
    paint();
  }, [ed, fallback]);

  useEffect(() => {
    state.current = { hits: [], caretAt: () => -1, asked: new Set(), first: true };
    const t = setTimeout(rescan, 50);
    const el = ed.current;
    return () => { clearTimeout(t); clearTimeout(askTimer.current); clearTimeout(scanTimer.current); painted.delete(el); paint(); };
  }, [note.id]); // eslint-disable-line react-hooks/exhaustive-deps
  // repaint when the calendar changes (an event added here or elsewhere)
  const evCount = calBridge.events.length;
  useEffect(() => { if (!state.current.first) rescan(); }, [evCount, rescan]);

  const caretIndex = () => {
    const sel = window.getSelection();
    if (!sel?.rangeCount || !sel.isCollapsed || !ed.current?.contains(sel.anchorNode)) return -1;
    return state.current.caretAt(sel.anchorNode, sel.anchorOffset);
  };

  /** Call on every input in the editor. */
  const onInput = () => {
    if (pop?.mode === "ask") setPop(null);
    clearTimeout(scanTimer.current); clearTimeout(askTimer.current);
    scanTimer.current = setTimeout(rescan, 250);
    // once you pause after typing a date, ask about it
    askTimer.current = setTimeout(() => {
      rescan();
      if (document.activeElement !== ed.current || !calBridge.add) return;
      const i = caretIndex();
      const st = state.current;
      const h = st.hits.find((x) => x.explicit && i >= x.end && i <= x.end + 1 && !st.asked.has(x.key) && !isAdded(x));
      if (h) { st.asked.add(h.key); setPop({ hit: h, mode: "ask" }); }
    }, 1300);
  };

  /** Call on click in the editor: clicking inside a date opens the popup. */
  const onClick = () => {
    if (!calBridge.add) return;
    const sel = window.getSelection();
    if (!sel?.rangeCount || !sel.isCollapsed) return;
    rescan();
    const i = caretIndex();
    const h = state.current.hits.find((x) => i > x.start && i < x.end);
    if (h) { state.current.asked.add(h.key); setPop({ hit: h, mode: "form" }); }
  };

  const close = (refocus) => { setPop(null); if (refocus) ed.current?.focus(); };
  const popup = pop && <DatePopup key={pop.hit.key + pop.mode} pop={pop} setPop={setPop} note={note} onClose={close} onAdded={() => { close(true); setTimeout(rescan, 300); }} />;
  return { onInput, onClick, popup };
}

export function DatePopup({ pop, setPop, note, onClose, onAdded }) {
  const { hit, mode } = pop;
  const box = useRef(null);
  const [at, setAt] = useState(null);
  const [f, setF] = useState({ title: hit.title, kind: "Event", location: "", date: hit.date, end: hit.endDate || "", time: hit.time || "", endTime: hit.timeEnd || "" });
  const [busy, setBusy] = useState(false);

  // sit just under the date (or above it near the bottom of the screen), and follow it when the page scrolls
  useEffect(() => {
    const place = () => {
      const r = hit.range.getBoundingClientRect();
      if (!r.width && !r.height) return onClose(false);
      const w = box.current?.offsetWidth || 300, hgt = box.current?.offsetHeight || 60;
      const below = r.bottom + 8 + hgt < window.innerHeight;
      setAt({ left: Math.max(8, Math.min(r.left, window.innerWidth - w - 8)), top: below ? r.bottom + 6 : Math.max(8, r.top - hgt - 6) });
    };
    place();
    const raf = requestAnimationFrame(place);
    window.addEventListener("scroll", place, true);
    window.addEventListener("resize", place);
    return () => { cancelAnimationFrame(raf); window.removeEventListener("scroll", place, true); window.removeEventListener("resize", place); };
  }, [hit, mode]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const key = (e) => e.key === "Escape" && (e.preventDefault(), onClose(true));
    const down = (e) => { if (box.current && !box.current.contains(e.target)) onClose(false); };
    document.addEventListener("keydown", key, true);
    document.addEventListener("mousedown", down, true);
    return () => { document.removeEventListener("keydown", key, true); document.removeEventListener("mousedown", down, true); };
  }, [onClose]);

  const add = async (v = f) => {
    if (!calBridge.add || busy) return;
    refreshOnClick(calBridge.gcalOn);
    setBusy(true);
    const title = v.title.trim() || "Event";
    const from = note.from || (note.private ? "From a private note." : `From your note "${note.title || "Untitled note"}".`);
    const id = await calBridge.add({ title, kind: v.kind || "Event", start: v.date, end: v.end && v.end > v.date ? v.end : "", time: v.time.trim(), endTime: v.endTime.trim(), location: (v.location || "").trim(), notes: from, todos: [] },
      `On your calendar: ${title}, ${niceDate(v.date)}${v.time ? ` at ${v.time}` : ""}.`);
    setBusy(false);
    if (id) onAdded();
  };

  const sameDay = calBridge.events.filter((e) => e.start === f.date);
  const when = `${niceDate(hit.date)}${hit.endDate ? ` – ${niceDate(hit.endDate)}` : ""}${hit.time ? ` · ${timeText(hit)}` : ""}`;
  const style = at ? { left: at.left, top: at.top } : { left: -9999, top: 0 };

  return createPortal(
    mode === "ask" ? (
      <div ref={box} className="date-pop is-ask" style={style} role="dialog" aria-label="Add this date to your calendar?">
        <CalendarPlus size={15} aria-hidden="true" />
        <span className="date-pop-q"><strong>{when}</strong><span className="muted"> · Add to calendar?</span></span>
        <button className="btn btn-sm btn-primary" disabled={busy} onClick={() => add()}>Add</button>
        <button className="btn btn-sm btn-ghost" onClick={() => setPop({ hit, mode: "form" })}>Edit</button>
        <button className="btn btn-sm btn-ghost" onClick={() => onClose(true)} aria-label="Not now"><X size={14} /></button>
      </div>
    ) : (
      <form ref={box} className="date-pop is-form" style={style} role="dialog" aria-label="Add to calendar" onSubmit={(e) => { e.preventDefault(); add(); }}>
        <div className="flex items-center justify-between gap-2">
          <strong className="flex items-center gap-2" style={{ fontSize: "0.9375rem" }}><CalendarPlus size={15} /> Add to calendar</strong>
          <button type="button" className="btn btn-sm btn-ghost" onClick={() => onClose(true)} aria-label="Close"><X size={14} /></button>
        </div>
        <label><span className="lbl">What</span><input className="inp" autoFocus value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder="Event" /></label>
        <label><span className="lbl">Where (optional)</span><input className="inp" value={f.location} onChange={(e) => setF({ ...f, location: e.target.value })} placeholder="Address or place" /></label>
        <label><span className="lbl">Kind</span>
          <select className="inp" value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value })}>{EVENT_KINDS.map((k) => <option key={k}>{k}</option>)}</select>
        </label>
        <div className="date-pop-row">
          <label><span className="lbl">Starts</span><input className="inp" type="date" required value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></label>
          <label><span className="lbl">Start time</span><input className="inp" value={f.time} onChange={(e) => setF({ ...f, time: e.target.value })} placeholder="3:00 PM" /></label>
          <label><span className="lbl">Ends (if another day)</span><input className="inp" type="date" value={f.end} min={f.date} onChange={(e) => setF({ ...f, end: e.target.value })} /></label>
          <label><span className="lbl">End time</span><input className="inp" value={f.endTime} onChange={(e) => setF({ ...f, endTime: e.target.value })} placeholder="4:00 PM" /></label>
        </div>
        {sameDay.length > 0 && (
          <div className="muted" style={{ fontSize: "0.8125rem" }}>
            Already that day: {sameDay.slice(0, 3).map((e, i) => <span key={e.id}>{i ? ", " : ""}{sameDay.some((x) => norm(x.title) === norm(f.title)) && norm(e.title) === norm(f.title) && <Check size={12} style={{ verticalAlign: "-1px" }} />} {e.title}{e.time ? ` (${e.time})` : ""}</span>)}
            {sameDay.length > 3 && ` and ${sameDay.length - 3} more`}
          </div>
        )}
        <div className="flex gap-2 justify-end">
          <button type="button" className="btn btn-sm btn-ghost" onClick={() => onClose(true)}>Cancel</button>
          <button className="btn btn-sm btn-primary" disabled={busy || !f.date}><CalendarPlus size={14} /> {sameDay.some((e) => norm(e.title) === norm(f.title)) ? "Add another" : "Add to calendar"}</button>
        </div>
      </form>
    ),
    document.body,
  );
}

/**
 * Plain text (one line, like a My day item) with each date as a dotted-underlined link.
 * Clicking a date opens "Add to calendar"; clicking anywhere else calls onEdit.
 * Returns null when the text has no dates, so the caller can show its usual input.
 */
export function DateLinkedText({ text, from, time = "", className = "", style, onEdit }) {
  const [pop, setPop] = useState(null);
  const hits = text ? findDates(text) : [];
  if (!hits.length) return null;
  const parts = [];
  let at = 0;
  hits.forEach((h, i) => {
    if (h.start > at) parts.push(text.slice(at, h.start));
    const hit = { ...h, time: h.time || time, title: titleFrom(text, h, ""), key: `${h.text.toLowerCase()}|${h.date}|${i}` };
    const added = isAdded(hit);
    parts.push(
      <button key={i} type="button" className={`date-link${added ? " is-added" : ""}`} title={added ? "Already on your calendar. Click to add again" : "Add to calendar"}
        onClick={(e) => { e.stopPropagation(); const el = e.currentTarget; setPop({ hit: { ...hit, range: { getBoundingClientRect: () => el.getBoundingClientRect() } }, mode: "form" }); }}>
        {text.slice(h.start, h.end)}
      </button>,
    );
    at = h.end;
  });
  if (at < text.length) parts.push(text.slice(at));
  return (
    <>
      <span className={`ghost-inp date-text ${className}`} style={style} role="button" tabIndex={0} aria-label={`Edit ${text}`}
        onClick={onEdit} onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && e.target === e.currentTarget && (e.preventDefault(), onEdit())}>{parts}</span>
      {pop && <DatePopup key={pop.hit.key} pop={pop} setPop={setPop} note={{ title: "", private: false, from }} onClose={() => setPop(null)} onAdded={() => setPop(null)} />}
    </>
  );
}
