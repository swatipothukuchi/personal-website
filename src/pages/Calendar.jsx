import { useMemo, useState } from "react";
import { Plus, ChevronLeft, ChevronRight, Plane, Pencil, Trash2, ListPlus } from "lucide-react";
import { PageHead, Empty, Pill, FormModal, Checklist, opts, Pin, Seg } from "../lib/ui";
import { themeOf } from "../lib/themes";
import { GoogleStatus } from "../lib/GoogleCal";
import { refreshOnClick } from "../lib/gcal";
import { addDays, shortDate, longDate, todayISO, weekStart, relDay, daysUntil, tid } from "../lib/util";
import { KINDS, EVENT_KINDS, calendarItems, toneColor, WeekGrid, MonthGrid, monthWeeks, spanText } from "../lib/calendar";

export { EVENT_KINDS };
const FIELDS = [
  { key: "title", label: "What", required: true, wide: true },
  { key: "kind", label: "Kind", type: "select", options: opts(EVENT_KINDS) },
  { key: "location", label: "Where" },
  { key: "start", label: "Starts", type: "date", required: true },
  { key: "time", label: "Start time (optional)", placeholder: "7:30 PM" },
  { key: "end", label: "Ends (leave blank if it's one day)", type: "date", validate: (v, all) => (v && all.start && v < all.start ? "It can't end before it starts." : "") },
  { key: "endTime", label: "End time (optional)", placeholder: "10:00 PM" },
  { key: "notes", label: "Notes (confirmation numbers, who's coming…)", type: "textarea", wide: true },
];
const BLANK = { title: "", kind: "Event", time: "", endTime: "", start: todayISO(), end: "", location: "", notes: "", todos: [] };
const PACK = ["Book flights / train", "Book a place to stay", "Ask for time off", "Pack", "Arrange laundry / fridge clean-out before leaving", "Charger, ID, meds"];

export default function CalendarPage({ s, rows, lab, go, gcal, notify }) {
  const [events, api] = s.events;
  const today = todayISO();
  const thisWeek = weekStart(today);
  const [start, setStart] = useState(thisWeek);
  const [hidden, setHidden] = useState(() => new Set());
  const [editing, setEditing] = useState(null);
  const [view, setViewState] = useState(() => { try { return localStorage.getItem("home:cal-view") === "month" ? "month" : "week"; } catch { return "week"; } });
  const setView = (v) => { setViewState(v); try { localStorage.setItem("home:cal-view", v); } catch { /* private mode */ } };
  const thisMonth = `${today.slice(0, 7)}-01`;
  const [month, setMonth] = useState(thisMonth);
  const shiftMonth = (n) => { const d = new Date(`${month}T00:00:00`); d.setMonth(d.getMonth() + n); setMonth(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-01`); };
  const weeks = monthWeeks(month);
  const gridFrom = weeks[0], gridTo = addDays(weeks[weeks.length - 1], 6);

  const end = addDays(start, 6);
  const horizon = addDays(end, 42);
  const from = [start, today, view === "month" ? gridFrom : start].sort()[0];
  const to = [horizon, view === "month" ? gridTo : horizon].sort()[1];
  const all = useMemo(() => calendarItems({ ...rows, lab }, from, to), [rows, lab, from, to]);
  const shown = all.filter((it) => !hidden.has(it.kind));
  const week = shown.filter((it) => it.date >= start && it.date <= end);
  const later = shown.filter((it) => it.date > end && (!it.isEvent || it.first !== false) && it.kind !== "chore");
  const trips = events.filter((e) => e.kind === "Travel" && (e.end || e.start) >= today).sort((a, b) => a.start.localeCompare(b.start));

  const toggle = (k) => setHidden((h) => { const n = new Set(h); n.has(k) ? n.delete(k) : n.add(k); return n; });
  const open = (it) => {
    if (it.isEvent && it.ref) return setEditing({ ...BLANK, ...it.ref });
    if (it.kind === "plan") sessionStorage.setItem("home:openDay", it.ref.date); // open My day on that day
    go(it.page || KINDS[it.kind].page);
  };
  const save = async (v) => {
    refreshOnClick(gcal?.on); // Google access ran out: ask again while this is still a click
    const { id, createdAt, ...rest } = v;
    if (rest.end && rest.end <= rest.start) rest.end = ""; // same day
    if (!id && rest.kind === "Travel" && !(rest.todos || []).length) rest.todos = PACK.map((text) => ({ id: tid(), text, done: false, due: "" }));
    const ok = await (id ? api.update(id, rest, "Saved.") : api.add(rest, rest.kind === "Travel" ? "Trip added, with a starter checklist." : "Added to your calendar."));
    if (ok) setEditing(null);
  };

  return (
    <>
      <PageHead title="Calendar and travel">
        <Seg value={view} onChange={setView} label="View" options={[{ value: "week", label: "Week" }, { value: "month", label: "Month" }]} />
        {view === "week" ? <>
          <button className="btn" onClick={() => setStart(addDays(start, -7))} aria-label="Previous week"><ChevronLeft size={15} /></button>
          <button className="btn" onClick={() => setStart(thisWeek)}>This week</button>
          <button className="btn" onClick={() => setStart(addDays(start, 7))} aria-label="Next week"><ChevronRight size={15} /></button>
        </> : <>
          <button className="btn" onClick={() => shiftMonth(-1)} aria-label="Previous month"><ChevronLeft size={15} /></button>
          <button className="btn" onClick={() => setMonth(thisMonth)}>This month</button>
          <button className="btn" onClick={() => shiftMonth(1)} aria-label="Next month"><ChevronRight size={15} /></button>
        </>}
        <button className="btn" onClick={() => setEditing({ ...BLANK, kind: "Travel", end: "" })}><Plane size={15} /> Add trip</button>
        <button className="btn btn-primary" onClick={() => setEditing(BLANK)}><Plus size={15} /> Add event</button>
      </PageHead>

      {gcal?.on && <div className="flex justify-end mb-2"><GoogleStatus g={gcal} notify={notify} /></div>}
      <div className="flex flex-wrap gap-2 mb-4" role="group" aria-label="Show">
        {Object.entries(KINDS).map(([k, v]) => (
          <button key={k} className="btn btn-sm" aria-pressed={!hidden.has(k)} onClick={() => toggle(k)} style={{ opacity: hidden.has(k) ? 0.5 : 1, borderLeft: `4px solid ${toneColor(v.tone)}` }}>
            {v.label}
          </button>
        ))}
      </div>

      <section className="panel mb-6">
        <div className="px-4 py-3" style={{ borderBottom: "1px solid var(--line)" }}><h2 className="h2">{view === "week" ? `${shortDate(start)} – ${shortDate(end)}` : new Date(`${month}T00:00:00`).toLocaleDateString(undefined, { month: "long", year: "numeric" })}</h2></div>
        {view === "week" ? <WeekGrid items={week} start={start} onItem={open} onAdd={(d) => setEditing({ ...BLANK, start: d })} />
          : <MonthGrid items={shown.filter((it) => it.date >= gridFrom && it.date <= gridTo)} month={month} onItem={open} onDay={(d) => { setStart(weekStart(d)); setView("week"); }} onAdd={(d) => setEditing({ ...BLANK, start: d })} />}
      </section>

      <div className="grid gap-4 lg:grid-cols-2 items-start">
        <section className="panel">
          <div className="px-4 py-3" style={{ borderBottom: "1px solid var(--line)" }}><h2 className="h2">After this week</h2><p className="muted" style={{ margin: "2px 0 0", fontSize: "0.8125rem" }}>Next six weeks. Repeating chores are left out here.</p></div>
          {later.length === 0 ? <Empty>Nothing else coming up.</Empty> : (
            <ul style={{ listStyle: "none", padding: 0, margin: 0 }}>
              {later.slice(0, 60).map((it) => (
                <li key={it.id}>
                  <button className="linkish flex items-center gap-3 w-full px-4 py-2" style={{ borderTop: "1px solid var(--line)" }} onClick={() => open(it)}>
                    <span style={{ width: 4, alignSelf: "stretch", borderRadius: 2, background: toneColor(KINDS[it.kind].tone) }} />
                    <span style={{ width: "6.5rem", flex: "none", fontSize: "0.8125rem" }} className="muted">{longDate(it.date)}</span>
                    <span style={{ flex: 1 }}><strong style={{ fontSize: "0.875rem" }}>{it.title}</strong>{it.sub && <span className="muted" style={{ fontSize: "0.8125rem" }}> · {it.sub}</span>}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        <div className="grid gap-4 content-start">
        <Pin src={themeOf(s.look[0]).art.header} tilt="2deg" className="pin-top" />
        <section className="panel">
          <div className="flex items-center justify-between px-4 py-3" style={{ borderBottom: "1px solid var(--line)" }}>
            <h2 className="h2">Trips</h2>
            <button className="btn btn-sm" onClick={() => setEditing({ ...BLANK, kind: "Travel" })}><Plus size={13} /> Add trip</button>
          </div>
          {trips.length === 0 ? <Empty>No trips planned.</Empty> : trips.map((e) => (
            <div key={e.id} className="p-4" style={{ borderTop: "1px solid var(--line)" }}>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <strong>{e.title}</strong>
                  <div className="muted" style={{ fontSize: "0.8125rem" }}>{[spanText(e), e.location].filter(Boolean).join(" · ")}</div>
                </div>
                <div className="flex items-center gap-1">
                  <Pill tone={daysUntil(e.start) <= 7 ? "warn" : "info"}>{daysUntil(e.start) <= 0 ? "Now" : relDay(e.start)}</Pill>
                  <button className="btn btn-ghost btn-sm" aria-label={`Edit ${e.title}`} onClick={() => setEditing({ ...BLANK, ...e })}><Pencil size={14} /></button>
                </div>
              </div>
              {e.notes && <div className="rich muted mt-1" style={{ fontSize: "0.8125rem" }}>{e.notes}</div>}
              <div className="mt-2">
                {!(e.todos || []).length && <button className="btn btn-ghost btn-sm mb-1" onClick={() => api.update(e.id, { todos: PACK.map((text) => ({ id: tid(), text, done: false, due: "" })) })}><ListPlus size={13} /> Add the usual checklist</button>}
                <Checklist items={e.todos || []} dates compact onChange={(todos) => api.update(e.id, { todos })} placeholder="Add to the trip checklist" />
              </div>
            </div>
          ))}
        </section>
        </div>
      </div>


      {editing && <FormModal key={editing.id || "new"} title={editing.id ? `Edit ${editing.title}` : editing.kind === "Travel" ? "Add trip" : "Add event"} fields={FIELDS} initial={editing}
        onSave={save} onClose={() => setEditing(null)} saveLabel={editing.id ? "Save" : "Add"}
        onDelete={editing.id ? () => api.remove(editing.id, "Removed.") : undefined} />}
    </>
  );
}
