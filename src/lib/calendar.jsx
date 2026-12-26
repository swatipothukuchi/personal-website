import { addDays, ISO, todayISO, shortDate, weekDays, weekStart } from "./util";
import { daySlots, minutesOf } from "./DaySchedule";

/** Every kind of dated thing on the site, with the page that manages it. */
export const KINDS = {
  event: { label: "Events", tone: "accent", page: "calendar" },
  travel: { label: "Travel", tone: "info", page: "calendar" },
  interview: { label: "Interviews", tone: "good", page: "grad" },
  grad: { label: "Grad school", tone: "warn", page: "calendar" },
  work: { label: "Work", tone: "lab", page: "work" },
  chore: { label: "Chores", tone: "muted", page: "chores" },
  plan: { label: "My schedule", tone: "duck", page: "day" },
  task: { label: "Tasks", tone: "accent", page: "today" },
};
/** The kinds you can pick for an event. */
export const EVENT_KINDS = ["Event", "Grad school", "Interview", "Travel", "Appointment", "Birthday", "Social", "Other"];
export const toneColor = (t) => `var(--${t})`;

export const choreEvery = (c) => Math.max(1, Number(c.everyDays) || 7);
/**
 * Times you're away, when chores stop: [{ id, from, to }]. Shell keeps this in step with
 * Settings → home.chorePauses, so every page agrees on when a chore is due.
 */
export const chorePauses = { list: [] };
export const pauseOn = (d) => chorePauses.list.find((p) => d >= p.from && d <= p.to);
/** Moves a date out of any pause, to the day after it ends. */
export function afterPauses(d) {
  for (let i = 0, p = pauseOn(d); p && i < 20; p = pauseOn(d), i++) d = addDays(p.to, 1);
  return d;
}
const rawDue = (c) => (ISO.test(c.lastDone || "") ? addDays(c.lastDone, choreEvery(c)) : todayISO());
/** When a chore is next due. Due during a pause, or overdue while you're away: the day after you're back. */
export function nextDue(c) {
  const d = rawDue(c);
  const away = pauseOn(todayISO());
  return afterPauses(away && d < away.from ? away.from : d);
}

/**
 * Everything with a date between from and to (inclusive), as
 * { id, date, kind, title, sub, ref }. Repeating chores and multi-day events are expanded.
 */
export function calendarItems({ events = [], programs = [], chores = [], worktodos = [], tasks = [], days = [], lab }, from, to) {
  const out = [];
  const push = (kind, id, date, title, sub, extra) => {
    if (ISO.test(date || "") && date >= from && date <= to) out.push({ id: `${kind}:${id}`, kind, date, title, sub, ...extra });
  };

  events.forEach((e) => {
    if (!ISO.test(e.start || "")) return;
    const kind = e.kind === "Travel" ? "travel" : e.kind === "Interview" ? "interview" : e.kind === "Grad school" ? "grad" : "event";
    const end = ISO.test(e.end || "") && e.end >= e.start ? e.end : e.start;
    const multi = end !== e.start;
    const total = Math.round((new Date(end) - new Date(e.start)) / 86400000) + 1;
    for (let d = e.start, i = 0; d <= end && i < 90; d = addDays(d, 1), i++) {
      const first = d === e.start, last = d === end;
      const when = !multi ? [e.time, e.endTime].filter(Boolean).join(" – ")
        : first ? `${e.time ? `${e.time} · ` : ""}until ${shortDate(end)}${e.endTime ? ` ${e.endTime}` : ""}`
          : last ? `last day${e.endTime ? ` · until ${e.endTime}` : ""}` : `day ${i + 1} of ${total}`;
      push(kind, `${e.id}:${d}`, d, e.title, [when, e.location].filter(Boolean).join(" · "),
        { ref: e, isEvent: true, first, last, multi, spanEnd: end, time: first ? hhmmOf(e.time) : "" });
    }
  });

  programs.forEach((p) => (p.todos || []).filter((t) => !t.done).forEach((t) =>
    push("grad", `pt:${p.id}:${t.id}`, t.due, t.text, `To do · ${p.school || "Grad school"}`, { ref: p, page: "grad" })));
  programs.forEach((p) => push("interview", p.id, p.interviewDate, `Interview: ${p.school}`, [p.interviewTime, p.program, p.interviewFormat].filter(Boolean).join(" · "), { ref: p }));

  chores.forEach((c) => {
    const every = choreEvery(c);
    let d = nextDue(c);
    if (d < from) d = addDays(d, Math.ceil((Math.round((new Date(from) - new Date(d)) / 86400000)) / every) * every);
    for (let i = 0; (d = afterPauses(d)) <= to && i < 60; d = addDays(d, every), i++) push("chore", `${c.id}:${d}`, d, c.name, c.quarters ? `${c.quarters} quarters` : "", { ref: c });
  });


  worktodos.filter((t) => !t.done).forEach((t) => push("work", `w:${t.id}`, t.due, t.text, "My work to-do", { ref: t }));
  tasks.filter((t) => !t.done).forEach((t) => {
    const steps = t.steps || [];
    push("task", t.id, t.due, t.title, steps.length ? `Task · ${steps.filter((x) => x.done).length}/${steps.length} steps` : "Task", { ref: t });
    steps.filter((x) => !x.done).forEach((x) => push("task", `${t.id}:${x.id}`, x.due, x.text, `Step · ${t.title}`, { ref: t }));
  });
  if (lab?.ready) {
    lab.tasks.filter((t) => !t.done).forEach((t) => push("work", `lt:${t.id}`, t.due, t.title, "Lab task", { ref: t }));
    lab.projects.filter((p) => (p.status || "Active") === "Active").forEach((p) =>
      (p.todos || []).filter((t) => !t.done).forEach((t) => push("work", `lp:${p.id}:${t.id}`, t.due, t.text, p.name)));
    lab.orders.filter((o) => !["Received", "Declined"].includes(o.status)).forEach((o) => push("work", `lo:${o.id}`, o.neededBy, `Order: ${o.item}`, o.status));
  }

  // What you planned on My day: schedule blocks and list items with a time.
  days.forEach((d) => {
    if (!ISO.test(d.date || "") || d.date < from || d.date > to) return;
    daySlots(d).forEach((b) => push("plan", `${d.date}:${b.id}`, d.date, b.title, `${clock(b.start)} – ${clock(b.end)}`, { time: hhmm(b.start), ref: { date: d.date } }));
    const walk = (items) => (items || []).forEach((it) => {
      if (/^\d{2}:\d{2}$/.test(it.time || "")) {
        const m = minutesOf(it.time);
        push("plan", `${d.date}:${it.id}`, d.date, it.text, `${clock(m)} · on your list${it.done ? " · done" : ""}`, { time: it.time, ref: { date: d.date } });
      }
      walk(it.children);
    });
    walk(d.items);
  });

  // Each day in time order, untimed things after.
  return out.sort((a, b) => a.date.localeCompare(b.date) || byTime(a, b) || a.kind.localeCompare(b.kind) || a.title.localeCompare(b.title));
}

const byTime = (a, b) => { const x = a.time || "99:99", y = b.time || "99:99"; return x < y ? -1 : x > y ? 1 : 0; };
const hhmm = (m) => `${String(Math.floor(m / 60) % 24).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
const hhmmOf = (t) => { const m = minutesOf(t); return m == null ? "" : hhmm(m); };
const clock = (m) => { const h = Math.floor(m / 60) % 24; const mm = m % 60; return `${((h + 11) % 12) + 1}${mm ? `:${String(mm).padStart(2, "0")}` : ""}${h < 12 ? "am" : "pm"}`; };

/** "Dec 19 – 21" / "Dec 19, 6:00 PM – Dec 21, 2:00 PM" / "Dec 19, 3:00 PM – 4:30 PM" */
export function spanText(e) {
  const end = e.end && e.end > e.start ? e.end : "";
  const at = (d, t) => `${shortDate(d)}${t ? `, ${t}` : ""}`;
  if (!end) return `${at(e.start, e.time)}${e.endTime ? ` – ${e.endTime}` : ""}`;
  return `${at(e.start, e.time)} – ${at(end, e.endTime)}`;
}

/** Events that run over several days, as bars across the week: { it, from, to, row, before, after }. */
function spanBars(items, days) {
  const seen = new Map();
  items.filter((it) => it.multi && it.ref?.id).forEach((it) => {
    const col = days.indexOf(it.date);
    if (col < 0) return;
    const k = `${it.kind}:${it.ref.id}`;
    const b = seen.get(k);
    if (b) b.to = Math.max(b.to, col); else seen.set(k, { it, from: col, to: col });
  });
  const bars = [...seen.values()].sort((a, b) => a.from - b.from || (b.to - b.from) - (a.to - a.from));
  const rows = [];
  bars.forEach((b) => {
    let r = rows.findIndex((end) => end < b.from);
    if (r < 0) { r = rows.length; rows.push(-1); }
    rows[r] = b.to; b.row = r;
    b.before = b.it.ref.start < days[b.from];
    b.after = b.it.spanEnd > days[b.to];
  });
  return bars;
}

/** Seven columns, Monday to Sunday, with every dated item on its day. Multi-day events run across the top. */
export function WeekGrid({ items, start, onItem, onAdd, compact = false }) {
  const today = todayISO();
  const days = weekDays(start);
  const bars = spanBars(items, days);
  return (
    <>
    {bars.length > 0 && (
      <div className="span-lane" style={{ gridTemplateRows: `repeat(${Math.max(...bars.map((b) => b.row)) + 1}, auto)` }}>
        {bars.map((b) => (
          <button key={b.it.id} className={`span-bar ${b.before ? "cont-l" : ""} ${b.after ? "cont-r" : ""}`} onClick={() => onItem(b.it)}
            style={{ gridColumn: `${b.from + 1} / ${b.to + 2}`, gridRow: b.row + 1, "--tone": toneColor(KINDS[b.it.kind].tone) }}
            title={`${b.it.title} · ${spanText(b.it.ref)}`}>
            <span className="span-title">{b.it.title}</span>
            <span className="span-when">{spanText(b.it.ref)}</span>
          </button>
        ))}
      </div>
    )}
    <div className="grid md:grid-cols-7">
      {weekDays(start).map((d, i) => {
        const list = items.filter((it) => it.date === d);
        const date = new Date(d + "T00:00:00");
        const isToday = d === today;
        return (
          <div key={d} className={`sched-day${d < today ? " is-past" : ""}${onAdd ? " can-add" : ""}`} style={{ borderLeft: i ? "1px solid var(--line)" : undefined }}
            onClick={onAdd ? (e) => !e.target.closest("button") && onAdd(d) : undefined} title={onAdd ? `Add an event on ${shortDate(d)}` : undefined}>
            <div className="sched-dayhead" style={isToday ? { background: "var(--accent-soft)", color: "var(--accent)" } : undefined}>
              <span>{date.toLocaleDateString(undefined, { weekday: "short" })}</span>
              <span style={{ fontWeight: 600 }}>{date.getDate()}</span>
              {isToday && <span style={{ fontSize: "0.75rem" }}>Today</span>}
            </div>
            <div className="sched-list" style={{ minHeight: compact ? 56 : 120 }}>
              {onAdd && <span className="add-hint" aria-hidden="true">+ Add</span>}
              {list.length === 0 ? <span className="muted md:hidden" style={{ fontSize: "0.8125rem" }}>{onAdd ? "Nothing · tap to add" : "Nothing"}</span>
                : list.map((it) => (
                  <button key={it.id} className={`sched-item ${it.multi ? "is-span-day" : ""}`} style={{ "--tone": toneColor(KINDS[it.kind].tone) }} onClick={() => onItem(it)}>
                    <span className="sched-title">{it.title}</span>
                    {it.sub && <span className="muted sched-sub">{it.sub}</span>}
                  </button>
                ))}
            </div>
          </div>
        );
      })}
    </div>
    </>
  );
}

/** The weeks shown for a month: Monday of the week the 1st falls in, through the week of the last day. */
export function monthWeeks(month) {
  const first = `${month.slice(0, 7)}-01`;
  const d = new Date(`${first}T00:00:00`);
  const last = new Date(d.getFullYear(), d.getMonth() + 1, 0);
  const lastIso = `${last.getFullYear()}-${String(last.getMonth() + 1).padStart(2, "0")}-${String(last.getDate()).padStart(2, "0")}`;
  const weeks = [];
  for (let w = weekStart(first); w <= lastIso; w = addDays(w, 7)) weeks.push(w);
  return weeks;
}

/** A month at a glance. Multi-day events run across each week; a busy day shows "N more". */
export function MonthGrid({ items, month, onItem, onDay, onAdd, max = 3 }) {
  const today = todayISO();
  const mo = month.slice(0, 7);
  const weeks = monthWeeks(month);
  return (
    <div className="month">
      <div className="month-head">{weekDays(weeks[0]).map((d) => <span key={d}>{new Date(`${d}T00:00:00`).toLocaleDateString(undefined, { weekday: "short" })}</span>)}</div>
      {weeks.map((w) => {
        const days = weekDays(w);
        const bars = spanBars(items, days);
        const lanes = bars.length ? Math.max(...bars.map((b) => b.row)) + 1 : 0;
        return (
          <div key={w} className="month-week" style={{ gridTemplateRows: `auto repeat(${lanes}, auto) 1fr` }}>
            {days.map((d, i) => (
              <button key={d} className={`month-num ${d.slice(0, 7) !== mo ? "is-out" : ""} ${d === today ? "is-today" : ""}`} style={{ gridColumn: i + 1, gridRow: 1 }}
                onClick={() => onDay(d)} aria-label={`Open the week of ${shortDate(d)}`}>{Number(d.slice(8))}</button>
            ))}
            {bars.map((b) => (
              <button key={b.it.id} className={`span-bar is-thin ${b.before ? "cont-l" : ""} ${b.after ? "cont-r" : ""}`} onClick={() => onItem(b.it)}
                style={{ gridColumn: `${b.from + 1} / ${b.to + 2}`, gridRow: b.row + 2, "--tone": toneColor(KINDS[b.it.kind].tone) }} title={`${b.it.title} · ${spanText(b.it.ref)}`}>
                <span className="span-title">{b.it.title}</span>
              </button>
            ))}
            {days.map((d, i) => {
              const list = items.filter((it) => it.date === d && !it.multi);
              return (
                <div key={d} className={`month-cell ${d.slice(0, 7) !== mo ? "is-out" : ""}${onAdd ? " can-add" : ""}`} style={{ gridColumn: i + 1, gridRow: lanes + 2 }}
                  onClick={onAdd ? (e) => !e.target.closest("button") && onAdd(d) : undefined} title={onAdd ? `Add an event on ${shortDate(d)}` : undefined}>
                  {list.slice(0, max).map((it) => (
                    <button key={it.id} className="month-item" style={{ "--tone": toneColor(KINDS[it.kind].tone) }} onClick={() => onItem(it)} title={[it.title, it.sub].filter(Boolean).join(" · ")}>
                      {it.time && <span className="month-time">{clock(minutesOf(it.time))}</span>}{it.title}
                    </button>
                  ))}
                  {list.length > max && <button className="month-more" onClick={() => onDay(d)}>{list.length - max} more</button>}
                </div>
              );
            })}
          </div>
        );
      })}
    </div>
  );
}
