import { useState } from "react";
import { Pause, X } from "lucide-react";
import { addDays, todayISO, shortDate, tid, ISO } from "./util";

/**
 * Stop chores while you're away. Shows pauses now or coming up, a button per upcoming trip,
 * and a from/to form. Saved in home.chorePauses; past pauses are dropped on the next save.
 */
export default function ChorePause({ home, saveHome, events = [], compact = false }) {
  const today = todayISO();
  const pauses = (home.chorePauses || []).filter((p) => p.to >= today).sort((a, b) => a.from.localeCompare(b.from));
  const [form, setForm] = useState(null);
  const save = (list, ok) => saveHome({ chorePauses: list.filter((p) => p.to >= today) }, ok);
  const add = (from, to, why) => {
    if (!ISO.test(from) || !ISO.test(to)) return;
    if (to < from) [from, to] = [to, from];
    save([...pauses, { id: tid(), from, to, why: why || "" }], `Chores paused ${shortDate(from)} – ${shortDate(to)}. Anything due then moves to ${shortDate(addDays(to, 1))}.`);
    setForm(null);
  };
  const covered = (e) => pauses.some((p) => p.from <= e.start && p.to >= (e.end || e.start));
  const trips = events.filter((e) => e.kind === "Travel" && ISO.test(e.start || "") && (e.end || e.start) >= today && e.start <= addDays(today, 60) && !covered(e))
    .sort((a, b) => a.start.localeCompare(b.start)).slice(0, 2);
  const now = pauses.find((p) => p.from <= today);

  return (
    <div className="grid gap-2" style={{ fontSize: "0.875rem" }}>
      {pauses.map((p) => (
        <div key={p.id} className="flex items-center gap-2" style={{ background: "var(--info-soft)", borderRadius: 8, padding: "6px 10px" }}>
          <Pause size={14} style={{ color: "var(--info)", flex: "none" }} />
          <span style={{ flex: 1 }}>
            <strong>{p === now ? "Chores paused" : "Chores will pause"}</strong> {shortDate(p.from)} – {shortDate(p.to)}{p.why ? ` · ${p.why}` : ""}
            <span className="muted"> · back on {shortDate(addDays(p.to, 1))}</span>
          </span>
          <button className="btn btn-ghost btn-sm" style={{ padding: "0 4px" }} aria-label={`Stop the pause from ${shortDate(p.from)}`} title="Remove this pause"
            onClick={() => save(pauses.filter((x) => x.id !== p.id), "Pause removed. Chores are back on their usual days.")}><X size={13} /></button>
        </div>
      ))}
      {form ? (
        <div className="flex flex-wrap items-end gap-2">
          <label><span className="lbl">Away from</span><input className="inp" type="date" value={form.from} onChange={(e) => setForm({ ...form, from: e.target.value })} /></label>
          <label><span className="lbl">Back after</span><input className="inp" type="date" value={form.to} min={form.from} onChange={(e) => setForm({ ...form, to: e.target.value })} /></label>
          <button className="btn btn-primary btn-sm" onClick={() => add(form.from, form.to)}>Pause chores</button>
          <button className="btn btn-ghost btn-sm" onClick={() => setForm(null)}>Cancel</button>
        </div>
      ) : (
        <div className="flex flex-wrap gap-2">
          {trips.map((e) => (
            <button key={e.id} className="btn btn-sm" onClick={() => add(e.start, ISO.test(e.end || "") && e.end >= e.start ? e.end : e.start, e.title)}>
              <Pause size={13} /> Pause chores for {e.title} ({shortDate(e.start)}{e.end && e.end > e.start ? ` – ${shortDate(e.end)}` : ""})
            </button>
          ))}
          <button className={`btn btn-sm${compact ? " btn-ghost" : ""}`} onClick={() => setForm({ from: today, to: addDays(today, 6) })}><Pause size={13} /> {trips.length ? "Other dates…" : "Pause chores while I'm away"}</button>
        </div>
      )}
    </div>
  );
}
