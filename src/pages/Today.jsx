import { createContext, useContext, useEffect, useMemo, useRef, useState } from "react";
import {
  ChevronLeft, ChevronRight, X, Plus, ArrowRight, Sprout, ShoppingCart, Luggage, WashingMachine, GraduationCap, ListChecks,
  ShoppingBasket, Briefcase, Clock, Cloud, Bell, Sunrise, ExternalLink, Utensils, MapPin,
} from "lucide-react";
import { Pill, Toggle, Callout, Seg } from "../lib/ui";
import { addDays, daysUntil, relDay, todayISO, shortDate, tid, ISO, money } from "../lib/util";
import { calendarItems, nextDue, choreEvery, KINDS, toneColor } from "../lib/calendar";
import { SECTIONS, guessSection } from "./Groceries";
import { monthSummary, monthOf, addPending, BUY_WORDS } from "../lib/budget";
import { PendingSpend } from "../lib/SpendLog";
import WorkTodos from "../lib/WorkTodos";
import { StickyBoard } from "../lib/notes";
import LabWorkList from "../lib/LabWorkList";
import ChorePause from "../lib/ChorePause";
import Sortable from "../lib/Sortable";
import { daySources } from "../lib/dueSources";
import { themeOf } from "../lib/themes";
import DaySchedule, { minutesOf } from "../lib/DaySchedule";
import { DateLinkedText } from "../lib/dateLinks";
import { findDates } from "../lib/dates";

const plain = (t) => String(t).replace(/^[^\p{L}\p{N}]+/u, "");
export const LOOK_DEFAULTS = { title: "simple list", icon: "🐥", cover: "" };
const fullDate = (iso) => new Date(iso + "T00:00:00").toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" });
/** "7:30 PM" / "19:00" / "9am" -> 19 / 19 / 9 */
function hourOf(t) {
  const m = String(t || "").trim().toLowerCase().match(/^(\d{1,2})(?::\d{2})?\s*(am|pm|a|p)?/);
  if (!m) return null;
  let h = Number(m[1]);
  if (m[2]?.startsWith("p") && h < 12) h += 12;
  if (m[2]?.startsWith("a") && h === 12) h = 0;
  return h;
}

/* ---- tiny tree helpers for nested to-dos ---- */
const mapTree = (items, id, fn) => items.map((x) => (x.id === id ? fn(x) : { ...x, children: x.children ? mapTree(x.children, id, fn) : x.children }));
const dropTree = (items, id) => items.filter((x) => x.id !== id).map((x) => ({ ...x, children: x.children ? dropTree(x.children, id) : x.children }));
const undone = (items) => items.filter((x) => !x.done && !x.src).map((x) => ({ ...x, id: tid(), children: undone(x.children || []) }));
const SRC_NAMES = { lab: "Lab Bench", work: "work", chore: "chores", buy: "groceries", grad: "grad school", iv: "grad school", ev: "the calendar", task: "Overview", step: "Overview" };
const pad2 = (n) => String(n).padStart(2, "0");
/** When a timed thing ends: the second time in "3:00 PM – 4:30 PM", or an hour after it starts. */
const endOf = (t, start, endTime) => {
  const parts = String(t || "").split(/\s*(?:–|—|-|to|until)\s*/i);
  const e = endTime ? minutesOf(endTime) : parts.length > 1 ? minutesOf(parts[1]) : null;
  return Math.min(e != null && e > start ? e : start + 60, 24 * 60);
};
const timeLabel = (hhmm) => { const m = /^(\d{2}):(\d{2})$/.exec(hhmm || ""); if (!m) return ""; const h = Number(m[1]); return `${((h + 11) % 12) + 1}${m[2] !== "00" ? `:${m[2]}` : ""}${h < 12 ? "am" : "pm"}`; };
/**
 * "9am call mom", "9:30 call mom", "call mom at 3pm", "call mom @ 15:00" -> { text: "call mom", time: "15:00", dur: 30 }
 * Ranges too: "3pm-6pm Dune 3", "3-6pm Dune 3", "Dune 3 from 3:30 to 6" -> { text: "Dune 3", time: "15:00", dur: 180 }
 */
const RANGE = "(\\d{1,2})(?::(\\d{2}))?\\s*(am|pm|a|p)?\\.?\\s*(?:-|–|—|to|until|till)\\s*(\\d{1,2})(?::(\\d{2}))?\\s*(am|pm|a|p)?\\.?";
function readRange(t) {
  const lead = t.match(new RegExp(`^(?:from\\s+)?${RANGE}\\s+(.+)$`, "i"));
  const trail = !lead && t.match(new RegExp(`^(.+?)\\s+(?:from\\s+|at\\s+|@\\s*)?${RANGE}$`, "i"));
  const m = lead || trail;
  if (!m) return null;
  const [h1, m1, a1, h2, m2, a2] = lead ? m.slice(1, 7) : m.slice(2, 8);
  const text = (lead ? m[7] : m[1]).trim();
  // needs am/pm or minutes somewhere, so "pages 3-6 of the paper" isn't read as a time
  if (!a1 && !a2 && !m1 && !m2 && !(trail && /\s(from|at|@)\s*\d/i.test(t))) return null;
  const mins = (h, mm, ap) => {
    let hh = Number(h); if (hh > 23 || Number(mm || 0) > 59) return null;
    ap = (ap || "").toLowerCase()[0];
    if (ap === "p" && hh < 12) hh += 12; else if (ap === "a" && hh === 12) hh = 0;
    else if (!ap && hh >= 1 && hh <= 7) hh += 12; // "3-6" means the afternoon
    return hh * 60 + Number(mm || 0);
  };
  let end = mins(h2, m2, a2 || a1);
  let start = mins(h1, m1, a1 || a2);
  if (start == null || end == null) return null;
  if (!a1 && a2 && start > end) start -= 12 * 60; // "11-1pm" starts at 11am
  if (start < 0) start += 12 * 60;
  if (end <= start) end += end + 12 * 60 > start ? 12 * 60 : 24 * 60; // "9:00-1:00" ends at 1pm; "10pm-1am" runs past midnight
  const dur = Math.min(end - start, 24 * 60);
  if (dur < 5) return null;
  return { text, time: `${pad2(Math.floor(start / 60))}:${pad2(start % 60)}`, dur };
}
function splitTime(raw) {
  const t = String(raw).trim();
  const toHHMM = (h, m, ap) => {
    let hh = Number(h); const mm = Number(m || 0);
    if (ap) { ap = ap[0]; if (ap === "p" && hh < 12) hh += 12; if (ap === "a" && hh === 12) hh = 0; }
    return hh <= 23 && mm <= 59 ? `${pad2(hh)}:${pad2(mm)}` : null;
  };
  const range = readRange(t);
  if (range) return range;
  let m = t.match(/^(\d{1,2})(?::(\d{2}))?\s*(am|pm|a|p)\b\.?\s+(.+)$/i) || t.match(/^(\d{1,2}):(\d{2})()\s+(.+)$/);
  if (m) { const time = toHHMM(m[1], m[2], m[3]?.toLowerCase()); if (time) return { text: m[4].trim(), time, dur: 30 }; }
  m = t.match(/^(.+?)\s+(?:at|@)\s*(\d{1,2})(?::(\d{2}))?\s*(am|pm|a|p)?$/i) || t.match(/^(.+?)\s+(\d{1,2})(?::(\d{2}))?\s*(am|pm)$/i);
  if (m && (m[3] || m[4] || /\s(at|@)\s*\d/i.test(t))) { const time = toHHMM(m[2], m[3], m[4]?.toLowerCase()); if (time) return { text: m[1].trim(), time, dur: 30 }; }
  return { text: t, time: "" };
}
/** Every item in a day's list (nested ones too) that has a time, for the schedule. */
export function timedItems(items, sources, date, path = []) {
  return (items || []).flatMap((it) => {
    const src = it.src && sources?.get(it.src);
    const time = it.time === "-" ? "" : it.time || src?.time || "";
    const here = /^\d{2}:\d{2}$/.test(time) ? [{ it, src, time, dur: Number(it.dur) || 30, done: src ? src.isDone(date) : !!it.done }] : [];
    return [...here, ...timedItems(it.children, sources, date, [...path, it.id])];
  });
}

/** Which day a list belongs to, and where its linked items live. */
const ListCtx = createContext({ date: "", sources: null, save: () => {}, dismissed: [], onBought: null });

/** Text you can click and edit in place, like a Notion block. */
function Editable({ value, onSave, className = "", placeholder, style, dates, dateTime }) {
  const [v, setV] = useState(value || "");
  const [editing, setEditing] = useState(false);
  useEffect(() => setV(value || ""), [value]);
  const commit = () => { setEditing(false); if (v !== (value || "")) onSave(v); };
  // Dates in the text are links to "Add to calendar" until you click in to edit.
  if (dates && !editing && findDates(value || "").length)
    return <DateLinkedText text={value} from={dates} time={dateTime} className={className} style={style} onEdit={() => setEditing(true)} />;
  return <input className={`ghost-inp ${className}`} style={style} value={v} placeholder={placeholder} aria-label={placeholder || "Edit"} autoFocus={editing}
    onChange={(e) => setV(e.target.value)} onBlur={commit} onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); if (e.key === "Escape") { setV(value || ""); e.currentTarget.blur(); } }} />;
}

/** One saved day: { date, items: [...], blocks: { hour: text }, hidden: [...] }. */
function useDay(days, api, date) {
  const doc = days.find((d) => d.date === date);
  const creating = useRef({});
  const save = async (patch) => {
    if (doc) return api.update(doc.id, patch);
    if (creating.current[date]) { const id = await creating.current[date]; return id && api.update(id, patch); }
    creating.current[date] = api.add({ date, items: [], blocks: {}, hidden: [], ...patch });
    return creating.current[date];
  };
  return [doc || { date, items: [], blocks: {}, hidden: [] }, save];
}

/**
 * A nested checklist. Top-level items are numbered, like the Notion page. Items can be dragged into a
 * new order. Items with a `src` are linked: their text and tick come from the real thing (a lab task,
 * a chore...), so ticking here ticks it there too.
 */
function DayList({ day, save, date, sources, onBought, placeholder = "add something to today" }) {
  const [text, setText] = useState("");
  const items = day.items || [];
  const setItems = (next) => save({ items: next });
  const add = () => {
    if (!text.trim()) return;
    const { text: t, time, dur } = splitTime(text);
    setItems([...items, { id: tid(), text: t, done: false, children: [], ...(time ? { time, dur: dur || 30 } : {}) }]);
    setText("");
  };
  return (
    <ListCtx.Provider value={{ date, sources, save, dismissed: day.dismissed || [], onBought }}>
      <ol style={{ listStyle: "none", padding: 0, margin: 0 }}>
        <Sortable items={items} onReorder={setItems} render={(it, i, drag) => (
          <Node key={it.id} it={it} n={i + 1} items={items} setItems={setItems} depth={0} drag={drag} />
        )} />
      </ol>
      <div className="row" style={{ paddingLeft: "2.9rem" }}>
        <Plus size={14} style={{ marginTop: 5, color: "var(--muted)" }} />
        <input className="ghost-inp" placeholder={placeholder} value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === "Enter" && add()} aria-label={placeholder} />
      </div>
    </ListCtx.Provider>
  );
}

function Node({ it, n, items, setItems, depth, drag }) {
  const { date, sources, save, dismissed, onBought } = useContext(ListCtx);
  const [open, setOpen] = useState(true);
  const [sub, setSub] = useState("");
  const [adding, setAdding] = useState(false);
  const kids = it.children || [];
  const update = (fn) => setItems(mapTree(items, it.id, fn));
  const addSub = () => {
    if (!sub.trim()) return;
    const { text: t, time, dur } = splitTime(sub);
    update((x) => ({ ...x, children: [...(x.children || []), { id: tid(), text: t, done: false, children: [], ...(time ? { time, dur: dur || 30 } : {}) }] }));
    setSub("");
  };
  const [timing, setTiming] = useState(false);
  const setTime = (v) => { setTiming(false); update((x) => (v ? { ...x, time: v, dur: x.dur || 30 } : (({ time: _t, dur: _d, ...rest }) => (rest.src ? { ...rest, time: "-" } : rest))(x))); };
  const left = kids.filter((k) => !k.done).length;
  const src = it.src && sources?.get(it.src);
  const gone = it.src && !src;
  const done = src ? src.isDone(date) : !!it.done;
  const time = it.time === "-" ? "" : it.time || src?.time || "";
  const toggle = () => {
    if (src) return src.tick(date);
    // Ticking off "buy …" asks what it cost, for the budget.
    if (!it.done && BUY_WORDS.test(it.text)) onBought?.(it.text.replace(BUY_WORDS, "").trim() || it.text);
    return update((x) => ({ ...x, done: !x.done }));
  };
  // Removing a linked item also stops it being added back to this day.
  const remove = () => (it.src ? save({ items: dropTree(items, it.id), dismissed: [...new Set([...dismissed, it.src])] }) : setItems(dropTree(items, it.id)));
  const setKids = (next) => update((x) => ({ ...x, children: next }));
  return (
    <li ref={drag?.rowRef} className={drag?.dragging ? "dragging" : ""}>
      <div className="row">
        {drag?.handle}
        {n != null && <span className="num-badge">{n}.</span>}
        {kids.length > 0
          ? <button className="tog" aria-expanded={open} onClick={() => setOpen(!open)} aria-label={open ? "Collapse" : "Expand"}><span className="tri">▶</span></button>
          : <input type="checkbox" checked={done} disabled={gone} onChange={toggle} aria-label={`Done: ${src?.text || it.text}`} />}
        {timing ? (
          <input className="inp time-inp" type="time" step={900} autoFocus defaultValue={time} aria-label={`Time for ${src?.text || it.text}`}
            onBlur={(e) => setTime(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); if (e.key === "Escape") setTiming(false); }} />
        ) : time ? (
          <button className="time-pill" title="Change the time" aria-label={`At ${timeLabel(time)}. Change the time`} onClick={() => setTiming(true)}>{timeLabel(time)}</button>
        ) : null}
        {it.src ? (
          <span style={{ flex: 1, minWidth: 0, padding: "2px 4px", fontWeight: depth === 0 ? 700 : 400 }}>
            <span className={done || gone ? "done-text" : ""}>{src?.text || it.text}</span>{" "}
            <span className={`src-tag${src?.tone === "lab" ? " src-lab" : ""}`}>{gone ? `no longer in ${SRC_NAMES[it.src.split(":")[0]] || "the list"}` : src.tag}</span>
            {src?.date && src.date < date && !done && <span className="muted" style={{ fontSize: "0.75rem", fontWeight: 500 }}> · was due {shortDate(src.date)}</span>}
          </span>
        ) : (
          <Editable value={it.text} className={it.done ? "done-text" : ""} style={{ fontWeight: depth === 0 ? 700 : 400 }} dates={`From your My day list (${shortDate(date)}).`} dateTime={timeLabel(time)}
            onSave={(t) => (t.trim() ? update((x) => ({ ...x, text: t.trim() })) : setItems(dropTree(items, it.id)))} />
        )}
        {kids.length > 0 && <span className="muted" style={{ fontSize: "0.75rem", paddingTop: 4, whiteSpace: "nowrap" }}>{left ? `${left} left` : "all done"}</span>}
        {!time && !timing && <button className="btn btn-ghost btn-sm x" style={{ padding: "0 4px" }} title="Add a time (it goes on the schedule)" aria-label={`Add a time to ${src?.text || it.text}`} onClick={() => setTiming(true)}><Clock size={13} /></button>}
        {depth < 2 && <button className="btn btn-ghost btn-sm x" style={{ padding: "0 4px" }} title="Add a sub-item" aria-label={`Add under ${src?.text || it.text}`} onClick={() => { setAdding(true); setOpen(true); }}><Plus size={13} /></button>}
        <button className="btn btn-ghost btn-sm x" style={{ padding: "0 4px" }} aria-label={`Remove ${src?.text || it.text} from this day`} title={it.src ? "Remove from this day" : "Delete"} onClick={remove}><X size={13} /></button>
      </div>
      {open && (kids.length > 0 || adding) && (
        <ul className="tree" style={{ paddingLeft: n != null ? "3.6rem" : "2.35rem" }}>
          <Sortable items={kids} onReorder={setKids} render={(k, _i, d) => (
            <Node key={k.id} it={k} n={null} items={items} setItems={setItems} depth={depth + 1} drag={d} />
          )} />
          {(adding || kids.length > 0) && (
            <li className="row" style={{ paddingLeft: "1.3rem" }}>
              <Plus size={13} style={{ marginTop: 5, color: "var(--muted)" }} />
              <input className="ghost-inp" autoFocus={adding} placeholder="add" value={sub} onChange={(e) => setSub(e.target.value)} aria-label={`Add under ${src?.text || it.text}`}
                onKeyDown={(e) => { if (e.key === "Enter") addSub(); if (e.key === "Escape") setAdding(false); }} onBlur={() => !sub && setAdding(false)} />
            </li>
          )}
        </ul>
      )}
    </li>
  );
}

/**
 * Puts everything due on a day into that day's list, once. Only for today and days ahead,
 * and only after the saved days have loaded, so a day is never saved twice.
 */
function useAutoAdd(date, day, save, sources, ready, labReady) {
  const asked = useRef(new Set());
  const items = day.items || [];
  const live = ready && date >= todayISO();
  const due = live ? sources.dueOn(date) : [];
  const dueKeys = new Set(due.map((x) => x.key));
  // Linked items whose real thing moved to another day (or was deleted) leave this day's list.
  // Ticked ones stay, crossed out. Lab Bench ones are only checked once Lab Bench has loaded.
  const stale = live ? items.filter((x) => {
    if (!x.src || dueKeys.has(x.src)) return false;
    const src = sources.get(x.src);
    if (!src) return x.src.startsWith("lab:") && labReady;
    return !src.isDone(date);
  }) : [];
  const have = new Set(items.map((x) => x.src).filter(Boolean));
  const skip = new Set(day.dismissed || []);
  const missing = due.filter((x) => !have.has(x.key) && !skip.has(x.key) && !asked.current.has(`${date}|${x.key}`));
  const sig = `${missing.map((x) => x.key).join("|")}#${stale.map((x) => x.id).join("|")}`;
  useEffect(() => {
    if (!missing.length && !stale.length) return;
    missing.forEach((x) => asked.current.add(`${date}|${x.key}`));
    stale.forEach((x) => asked.current.delete(`${date}|${x.src}`));
    const gone = new Set(stale.map((x) => x.id));
    save({ items: [...items.filter((x) => !gone.has(x.id)), ...missing.map((x) => ({ id: tid(), src: x.key, text: x.text, done: false, children: [] }))] });
  }, [date, sig]); // eslint-disable-line react-hooks/exhaustive-deps
}

/** A to-do that lives on another tab, shown here as a toggle like "buy groceries". */
function Linked({ n, icon, title, tag, onHide, go, page, children, count }) {
  const [open, setOpen] = useState(false);
  return (
    <li>
      <div className="row">
        <span className="num-badge">{n}.</span>
        <button className="tog" aria-expanded={open} onClick={() => setOpen(!open)}><span className="tri">▶</span><strong><span style={{ marginRight: 6 }}>{icon}</span>{title}</strong></button>
        {count != null && <span className="muted" style={{ fontSize: "0.75rem", paddingTop: 4 }}>{count}</span>}
        <span style={{ flex: 1 }} />
        <button className="src-tag x linkish" onClick={() => go(page)} title={`Open ${tag}`}>{tag} ↗</button>
        <button className="btn btn-ghost btn-sm x" style={{ padding: "0 4px" }} aria-label={`Hide ${title} for today`} title="Hide for today" onClick={onHide}><X size={13} /></button>
      </div>
      {open && <div style={{ paddingLeft: "3.2rem", paddingBottom: 4 }}>{children}</div>}
    </li>
  );
}
const Check = ({ checked = false, onChange, children, extra }) => (
  <div className="row"><input type="checkbox" checked={checked} onChange={onChange} aria-label={typeof children === "string" ? children : "Done"} /><span style={{ flex: 1 }} className={checked ? "done-text" : ""}>{children}</span>{extra}</div>
);

export default function Today({ s, rows, lab, go, notify, nt }) {
  const today = todayISO();
  // The Calendar tab can ask to open a particular day.
  const [date, setDate] = useState(() => { const asked = sessionStorage.getItem("home:openDay"); return ISO.test(asked || "") ? asked : today; });
  useEffect(() => { sessionStorage.removeItem("home:openDay"); }, []);
  const [days, dayApi, daysLoaded] = s.days;
  const [thoughts, thoughtApi] = s.thoughts;
  const [food, foodApi] = s.food;
  const [chores, choreApi] = s.chores;
  const [events, eventApi] = s.events;
  const [programs, progApi] = s.programs;
  const [home, saveHome] = s.home;
  const [look] = s.look;
  const [day, saveDay] = useDay(days, dayApi, date);
  const next = addDays(date, 1);
  const [nextDay, saveNext] = useDay(days, dayApi, next);
  const [thought, setThought] = useState("");
  const sources = daySources({ s, lab, notify });
  const [listView, setListViewState] = useState(() => localStorage.getItem("home:listView") || "day");
  const setListView = (v) => { setListViewState(v); localStorage.setItem("home:listView", v); };
  const [workView, setWorkViewState] = useState(() => localStorage.getItem("home:workView") || "today");
  const setWorkView = (v) => { setWorkViewState(v); localStorage.setItem("home:workView", v); };
  const buyNote = (name) => addPending(rows.budget, s.budget[1], name, "Shopping");
  useAutoAdd(date, day, saveDay, sources, daysLoaded, !!lab?.ready);
  useAutoAdd(next, nextDay, saveNext, sources, daysLoaded, !!lab?.ready);
  const isToday = date === today;
  const hidden = new Set(day.hidden || []);
  const hide = (k) => saveDay({ hidden: [...hidden, k] });

  /* ---- linked toggles from the other tabs ---- */
  const buy = food.filter((f) => f.status === "buy");
  const trips = events.filter((e) => e.kind === "Travel" && ISO.test(e.start || "") && e.start >= date && daysUntil(e.start) - daysUntil(date) <= 7 && (e.todos || []).length);
  const choresDue = chores.filter((c) => nextDue(c) <= date);
  const interviews = programs.filter((p) => ISO.test(p.interviewDate || "") && p.interviewDate >= date && daysUntil(p.interviewDate) - daysUntil(date) <= 10 && (p.todos || []).length);
  const linked = [];
  if (buy.length && !hidden.has("groceries")) linked.push({
    key: "groceries", icon: ShoppingCart, title: "Buy groceries", tag: "groceries", page: "groceries", count: `${buy.length} to get`,
    body: SECTIONS.filter((sec) => buy.some((f) => (f.section || guessSection(f.name)) === sec)).map((sec) => (
      <Toggle key={sec} label={plain(sec)} defaultOpen>
        {buy.filter((f) => (f.section || guessSection(f.name)) === sec).map((f) => (
          <Check key={f.id} onChange={async () => { if (await foodApi.update(f.id, { status: "have", where: f.where || "Fridge", boughtOn: today, buyBy: "" }, `${f.name} → kitchen`)) addPending(rows.budget, s.budget[1], f.name, "Groceries"); }}
            extra={f.buyBy && <Pill tone={daysUntil(f.buyBy) <= 1 ? "warn" : "neutral"}>by {shortDate(f.buyBy)}</Pill>}>{f.name}{f.qty ? ` · ${f.qty}` : ""}</Check>
        ))}
      </Toggle>
    )),
  });
  trips.forEach((e) => !hidden.has(`trip:${e.id}`) && linked.push({
    key: `trip:${e.id}`, icon: Luggage, title: `Pack for ${e.title}`, tag: "calendar", page: "calendar", count: `${relDay(e.start).toLowerCase()} · ${(e.todos || []).filter((t) => !t.done).length} left`,
    body: (e.todos || []).map((t) => <Check key={t.id} checked={t.done} onChange={() => eventApi.update(e.id, { todos: e.todos.map((x) => (x.id === t.id ? { ...x, done: !x.done } : x)) })}>{t.text}</Check>),
  }));
  if (choresDue.length && !hidden.has("chores")) linked.push({
    key: "chores", icon: WashingMachine, title: "Chores", tag: "chores", page: "chores", count: `${choresDue.length} due`,
    body: choresDue.map((c) => (
      <Check key={c.id} onChange={async () => {
        await choreApi.update(c.id, { lastDone: today, history: [today, ...(c.history || [])].slice(0, 30) }, `${c.name} done. Next: ${shortDate(addDays(today, choreEvery(c)))}`);
        const q = Number(c.quarters) || 0;
        if (q) saveHome({ quarters: Math.max(0, (Number(home.quarters) || 0) - q), quarterLog: [{ on: today, delta: -q, why: c.name }, ...(home.quarterLog || [])].slice(0, 25) });
      }} extra={nextDue(c) < date && <Pill tone="bad">{-daysUntil(nextDue(c))}d late</Pill>}>{c.name}{Number(c.quarters) ? ` · ${c.quarters} quarters` : ""}</Check>
    )),
  });
  interviews.forEach((p) => !hidden.has(`prep:${p.id}`) && linked.push({
    key: `prep:${p.id}`, icon: GraduationCap, title: `Prep for ${p.school}`, tag: "grad school", page: "grad", count: `interview ${relDay(p.interviewDate).toLowerCase()}`,
    body: (p.todos || []).map((t) => <Check key={t.id} checked={t.done} onChange={() => progApi.update(p.id, { todos: p.todos.map((x) => (x.id === t.id ? { ...x, done: !x.done } : x)) })}>{t.text}</Check>),
  }));

  /* ---- carry over unfinished items from the last day you used ---- */
  const prev = days.filter((d) => d.date < date && (d.items || []).some((x) => !x.done && !x.src)).sort((a, b) => b.date.localeCompare(a.date))[0];
  const carry = prev && day.carriedFrom !== prev.date ? undone(prev.items) : [];

  /* ---- what's happening at each hour ---- */
  const dayEvents = useMemo(() => calendarItems({ events, programs }, date, date), [events, programs, date]);
  // Things with a time elsewhere (calendar events, interviews, timed Lab Bench items) show on the schedule.
  const fixedSlots = [
    ...dayEvents.map((e) => ({ e, m: e.first === false ? null : minutesOf(e.ref?.time || e.ref?.interviewTime) })).filter((x) => x.m != null).map(({ e, m }) => ({
      id: `f:${e.id}`, title: e.title, start: m, end: endOf(e.ref?.time || e.ref?.interviewTime, m, e.multi ? "" : e.ref?.endTime), tone: e.kind === "interview" ? "duck" : "info",
      from: e.isEvent ? "Calendar" : "Grad school", onOpen: () => go(e.isEvent ? "calendar" : "grad"),
    })),
  ];
  // Items on the day's list with a time. Moving one on the schedule changes its time on the list.
  const listBlocks = timedItems(day.items, sources, date).map(({ it, src, time, dur, done }) => {
    const m = minutesOf(time);
    return { id: it.id, title: src?.text || it.text, start: m, end: Math.min(m + dur, 24 * 60), done, color: src?.tone === "lab" ? "lab" : "duck", linked: !!src };
  });
  const setItemTime = (id, start, end) => saveDay({ items: mapTree(day.items || [], id, (x) => ({ ...x, time: `${pad2(Math.floor(start / 60))}:${pad2(start % 60)}`, dur: end - start })) });
  const unsetItemTime = (id) => saveDay({ items: mapTree(day.items || [], id, ({ time: _t, dur: _d, ...rest }) => (rest.src ? { ...rest, time: "-" } : rest)) });
  const renameItem = (id, text) => saveDay({ items: mapTree(day.items || [], id, (x) => (x.src ? x : { ...x, text })) });
  const untimed = dayEvents.filter((e) => e.first === false || hourOf(e.ref?.time || e.ref?.interviewTime) == null);
  const meals = rows.meals.filter((m) => m.date === date);

  /* ---- heads up: things worth knowing that aren't in the list ---- */
  const heads = [];
  food.filter((f) => f.status === "have" && f.useBy && daysUntil(f.useBy) <= 2).forEach((f) => heads.push({ tone: daysUntil(f.useBy) < 0 ? "bad" : "warn", text: `use up ${f.name} (${relDay(f.useBy).toLowerCase()})`, page: "groceries" }));
  programs.filter((p) => ISO.test(p.interviewDate || "") && daysUntil(p.interviewDate) >= 0 && daysUntil(p.interviewDate) <= 14).forEach((p) => heads.push({ tone: "accent", text: `${p.school} interview ${relDay(p.interviewDate).toLowerCase()}`, page: "grad" }));
  const q = Number(home.quarters) || 0;
  if (chores.some((c) => Number(c.quarters) > 0) && q <= (Number(home.quartersLow) || 0)) heads.push({ tone: "warn", text: `only ${q} quarters left (${money(q * 0.25)})`, page: "chores" });
  const month = monthSummary(rows.budget, rows.spending, rows.contributions, monthOf(today));
  if (month.left < 150) heads.push({ tone: month.left < 0 ? "bad" : "warn", text: month.left < 0 ? `${money(-month.left, false)} over budget this month` : `only ${money(month.left, false)} left to spend this month`, page: "money" });
  calendarItems({ ...rows, lab }, addDays(date, 1), addDays(date, 6)).filter((it) => ["event", "grad", "travel", "interview"].includes(it.kind) && it.first !== false)
    .slice(0, 5).forEach((it) => heads.push({ tone: KINDS[it.kind].tone, text: `${it.title} · ${relDay(it.date).toLowerCase()}`, page: it.isEvent ? "calendar" : KINDS[it.kind].page }));

  const addThought = () => { if (!thought.trim()) return; thoughtApi.add({ text: thought.trim() }); setThought(""); };

  const ownLeft = (day.items || []).filter((x) => { const src = x.src && sources.get(x.src); return src ? !src.isDone(date) : x.src ? false : !x.done; }).length;
  const sortedThoughts = [...thoughts].sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));

  return (
    <div style={{ maxWidth: "72rem" }} className="mt-2">
      <header className="panel flex flex-col-reverse sm:flex-row" style={{ overflow: "hidden" }}>
        <div className="flex-1 flex flex-col justify-between gap-3 px-5 py-4" style={{ minWidth: 0 }}>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h1 className="h1">{fullDate(date)}</h1>
              <p className="muted" style={{ margin: "4px 0 0", fontSize: "0.875rem" }}>
                {isToday ? "Today" : relDay(date)} · {ownLeft ? `${ownLeft} thing${ownLeft > 1 ? "s" : ""} left on your list` : (day.items || []).length ? "your list is done" : "nothing on your list yet"}
              </p>
            </div>
            <div className="flex gap-1">
              <button className="btn" aria-label="Previous day" onClick={() => setDate(addDays(date, -1))}><ChevronLeft size={15} /></button>
              <button className="btn" onClick={() => setDate(today)}>Today</button>
              <button className="btn" aria-label="Next day" onClick={() => setDate(addDays(date, 1))}><ChevronRight size={15} /></button>
            </div>
          </div>
          <div className="flex flex-wrap gap-2" style={{ fontSize: "0.8125rem" }}>
            {meals.map((m) => <span key={m.id} className="chip"><Utensils size={11} /> {m.slot}: {m.title}</span>)}
            {untimed.map((e) => <span key={e.id} className="chip"><MapPin size={11} /> {e.title}</span>)}
          </div>
        </div>
        <div className="day-art" style={{ backgroundImage: `url(${look.cover || themeOf(look).art.day})`, backgroundPosition: look.cover ? "center" : themeOf(look).art.dayPos, ...(!look.cover && themeOf(look).art.dayRatio ? { aspectRatio: themeOf(look).art.dayRatio, height: "auto" } : {}) }} />
      </header>

      <PendingSpend s={s} notify={notify} style={{ marginTop: 16 }} />

      <div className="grid gap-4 lg:grid-cols-3 items-start mt-4">
        <div className="lg:col-span-2 grid gap-4">
          <Card icon={ListChecks} title={listView === "ahead" ? "Next 2 weeks" : "Today's list"} action={<span className="flex gap-2 items-center flex-wrap justify-end">
            <Seg label="List view" value={listView} onChange={setListView} options={[{ value: "day", label: "Today" }, { value: "ahead", label: "Next 2 weeks" }]} />
            {listView === "day" && carry.length > 0 && (
            <button className="btn btn-sm" onClick={() => saveDay({ items: [...(day.items || []), ...carry], carriedFrom: prev.date }).then(() => notify(`Brought over ${carry.length} from ${shortDate(prev.date)}.`))}>
              <ArrowRight size={13} /> Bring over {carry.length} from {relDay(prev.date).toLowerCase()}
            </button>
          )}</span>}>
            {listView === "ahead" ? <ListAhead days={days} dayApi={dayApi} sources={sources} from={date} />
              : <DayList day={day} save={saveDay} date={date} sources={sources} onBought={buyNote} />}
          </Card>

          <StickyBoard s={s} nt={nt} />

          <Card icon={ShoppingBasket} title="Errands and chores" action={hidden.size > 0 && <button className="btn btn-ghost btn-sm" onClick={() => saveDay({ hidden: [] })}>Show {hidden.size} hidden</button>}>
            <div className="mb-3"><ChorePause home={home} saveHome={saveHome} events={events} compact /></div>
            {linked.length === 0 ? <p className="muted" style={{ margin: 0, fontSize: "0.875rem" }}>Nothing to buy, pack or clean today.</p> : (
              <div className="grid gap-1">
                {linked.map(({ key, body, icon: Icon, title, count, page, tag }) => (
                  <Toggle key={key} label={<span className="flex items-center gap-2"><Icon size={15} style={{ color: "var(--accent)" }} /><strong>{title}</strong><span className="muted" style={{ fontSize: "0.8125rem" }}>{count}</span></span>}
                    right={<span className="flex gap-1 ml-auto">
                      <button className="btn btn-ghost btn-sm" onClick={() => go(page)} title={`Open ${tag}`} aria-label={`Open ${tag}`}><ExternalLink size={13} /></button>
                      <button className="btn btn-ghost btn-sm" onClick={() => hide(key)} title="Hide for today" aria-label={`Hide ${title} for today`}><X size={13} /></button>
                    </span>}>
                    <div style={{ paddingLeft: "1.3rem", paddingBottom: 6 }}>{body}</div>
                  </Toggle>
                ))}
              </div>
            )}
          </Card>

          <Card icon={Briefcase} title="Work" action={<span className="flex gap-2 items-center">
            <Seg label="Work view" value={workView} onChange={setWorkView} options={[{ value: "today", label: "Today" }, { value: "ahead", label: "Next 2 weeks" }]} />
            <button className="btn btn-sm" onClick={() => go("work")}>Open Work <ArrowRight size={13} /></button>
          </span>}>
            {workView === "ahead" ? <WorkAhead sources={sources} today={today} /> : <>
              <WorkTodos todos={rows.worktodos} api={s.worktodos[1]} openAreas />
              {lab.ready && <div className="mt-3"><Toggle defaultOpen label={<strong style={{ color: "var(--lab)" }}>Lab Bench, today</strong>}>
                <LabWorkList lab={lab} notify={notify} days={0} />
              </Toggle></div>}
            </>}
          </Card>
        </div>

        <div className="grid gap-4">
          <Card icon={Clock} title="Schedule" flush>
            <DaySchedule key={date} day={day} saveDay={saveDay} fixed={fixedSlots} isToday={isToday}
              tasks={listBlocks} onTaskTime={setItemTime} onTaskUnschedule={unsetItemTime} onTaskRename={renameItem} />
          </Card>

          {heads.length > 0 && (
            <Card icon={Bell} title="Coming up">
              {heads.map((h, i) => (
                <button key={i} className="linkish row w-full" style={{ fontSize: "0.875rem" }} onClick={() => go(h.page)}>
                  <span style={{ width: 8, height: 8, borderRadius: 99, background: toneColor(h.tone), marginTop: 7, flex: "none" }} />{h.text}
                </button>
              ))}
            </Card>
          )}
        </div>
      </div>

      <div className="mt-4">
        <Card icon={Sunrise} title={`Tomorrow · ${fullDate(next)}`} action={<button className="btn btn-sm" onClick={() => setDate(next)}>Open <ChevronRight size={13} /></button>}>
          <DayList day={nextDay} save={saveNext} date={next} sources={sources} onBought={buyNote} placeholder="add to tomorrow's list" />
        </Card>
      </div>
    </div>
  );
}

const aheadLabel = (d, today) => (d < today ? "Overdue" : d === today ? "Today" : d === addDays(today, 1) ? "Tomorrow"
  : new Date(`${d}T12:00`).toLocaleDateString(undefined, { weekday: "long", month: "short", day: "numeric" }));

/** Rows grouped by day, each with a checkbox. Row: { key, date, text, time, tag, tone, sub, depth, tick } */
function AheadList({ rows, today, empty }) {
  const groups = [];
  rows.forEach((x) => {
    const label = aheadLabel(x.date, today);
    const g = groups[groups.length - 1];
    if (g && g.label === label) g.items.push(x); else groups.push({ label, overdue: x.date < today, items: [x] });
  });
  if (!groups.length) return <p className="muted" style={{ margin: 0, fontSize: "0.875rem" }}>{empty}</p>;
  return (
    <div className="grid gap-3">
      {groups.map((g) => (
        <div key={g.label}>
          <div style={{ fontSize: "0.8125rem", fontWeight: 600, color: g.overdue ? "var(--bad)" : "var(--muted)", marginBottom: 2 }}>{g.label}</div>
          {g.items.map((x) => (
            <label key={x.key} className="row" style={{ alignItems: "flex-start", gap: 8, padding: "3px 0", paddingLeft: (x.depth || 0) * 22 }}>
              <input type="checkbox" checked={false} onChange={x.tick} aria-label={`Done: ${x.text}`} style={{ marginTop: 4 }} />
              <span style={{ flex: 1, minWidth: 0 }}>
                {timeLabel(x.time) && <span className="muted" style={{ fontSize: "0.8125rem" }}>{timeLabel(x.time)} · </span>}{x.text}{" "}
                {x.tag && <span className={`src-tag${x.tone === "lab" ? " src-lab" : ""}`}>{x.tag}</span>}
                {g.overdue && <span className="muted" style={{ fontSize: "0.75rem" }}> · was due {shortDate(x.date)}</span>}
                {x.sub && <div className="muted" style={{ fontSize: "0.75rem" }}>{x.sub}</div>}
              </span>
            </label>
          ))}
        </div>
      ))}
    </div>
  );
}
const byDate = (a, b) => a.date.localeCompare(b.date) || (a.time || "99").localeCompare(b.time || "99");
const fromSource = (x, today) => ({ key: x.key, date: x.date, text: x.text, time: x.time, tag: x.tag, tone: x.tone, sub: x.sub, tick: () => x.tick(today) });

/** Work (your work to-dos and Lab Bench) due in the next two weeks, by day. Overdue first. */
function WorkAhead({ sources, today }) {
  const last = addDays(today, 13);
  const rows = sources.all
    .filter((x) => (x.key.startsWith("work:") || x.key.startsWith("lab:")) && x.date && x.date <= last && !x.isDone(today))
    .map((x) => fromSource(x, today)).sort(byDate);
  return <AheadList rows={rows} today={today} empty="No work due in the next two weeks." />;
}

/**
 * Everything on your daily lists for the next two weeks: what you wrote on each day's list,
 * plus everything from the rest of the site due that day (overdue shows under Overdue).
 */
function ListAhead({ days, dayApi, sources, from }) {
  const last = addDays(from, 13);
  const rows = [];
  days.filter((d) => ISO.test(d.date || "") && d.date >= from && d.date <= last).forEach((d) => {
    const walk = (items, depth) => (items || []).forEach((it) => {
      if (it.src || it.done) return;
      rows.push({ key: `${d.date}:${it.id}`, date: d.date, text: it.text, time: /^\d{2}:\d{2}$/.test(it.time || "") ? it.time : "", depth,
        tick: () => dayApi.update(d.id, { items: mapTree(d.items || [], it.id, (x) => ({ ...x, done: true })) }) });
      walk(it.children, depth + 1);
    });
    walk(d.items, 0);
  });
  const dismissedOn = (date) => new Set(days.find((d) => d.date === date)?.dismissed || []);
  sources.all.filter((x) => x.date && x.date <= last && !x.isDone(from) && !dismissedOn(x.date < from ? from : x.date).has(x.key))
    .forEach((x) => rows.push(fromSource(x, from)));
  // a day's own items keep their order; between days, by date
  rows.sort((a, b) => a.date.localeCompare(b.date));
  return <AheadList rows={rows} today={from} empty="Nothing on your lists for the next two weeks." />;
}

function Card({ icon: Icon, title, action, children, flush }) {
  return (
    <section className="panel">
      <div className="flex items-center justify-between gap-2 px-4 py-3" style={{ borderBottom: "1px solid var(--line)" }}>
        <h2 className="h2 flex items-center gap-2"><Icon size={16} style={{ color: "var(--accent)" }} /> {title}</h2>
        {action}
      </div>
      <div className={flush ? "" : "px-4 py-3"}>{children}</div>
    </section>
  );
}
