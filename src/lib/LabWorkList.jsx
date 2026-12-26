import { useState } from "react";
import { Pill } from "./ui";
import { addDays, shortDate, todayISO } from "./util";
import { labWorkItems } from "./lab";

const fmtTime = (hhmm) => {
  if (!/^\d{2}:\d{2}$/.test(hhmm || "")) return "";
  const [h, m] = hhmm.split(":").map(Number);
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")} ${h < 12 ? "am" : "pm"}`;
};
const sortKey = (it) => `${it.date || "9999"} ${it.time || "99:99"}`;

/**
 * Your full Lab Bench work list, day by day. Ticking a box saves it to Lab Bench, so it's ticked there too,
 * and anything ticked in Lab Bench shows up ticked here straight away.
 */
export default function LabWorkList({ lab, notify, days = null }) {
  const [busy, setBusy] = useState({});
  const [showDone, setShowDone] = useState(false);
  const today = todayISO();
  const items = labWorkItems(lab);
  const open = items.filter((it) => !it.done).sort((a, b) => (b.urgent ? 1 : 0) - (a.urgent ? 1 : 0) || sortKey(a).localeCompare(sortKey(b)));
  const doneRecent = items.filter((it) => it.done && it.doneOn >= addDays(today, -7)).sort((a, b) => b.doneOn.localeCompare(a.doneOn));

  const last = days == null ? null : addDays(today, days);
  const upcomingDays = [...new Set(open.filter((it) => it.date > today && (!last || it.date <= last)).map((it) => it.date))].sort();
  const groups = [
    ["overdue", "Overdue", open.filter((it) => it.date && it.date < today)],
    ["today", "Today", open.filter((it) => it.date === today)],
    ...upcomingDays.map((d) => [d, `${d === addDays(today, 1) ? "Tomorrow · " : ""}${new Date(d + "T00:00:00").toLocaleDateString(undefined, { weekday: "long", month: "short", day: "numeric" })}`, open.filter((it) => it.date === d)]),
    ...(days == null ? [["nodate", "No date", open.filter((it) => !it.date)]] : []),
  ].filter(([, , l]) => l.length);

  const next = days == null ? null : open.find((it) => it.date > (last || today));
  const tick = async (it) => {
    setBusy((b) => ({ ...b, [it.key]: true }));
    try {
      await it.tick();
      notify?.(it.done ? `Reopened "${it.text}" in Lab Bench.` : `Done in Lab Bench: ${it.text}`);
    } catch (e) {
      console.error(e);
      notify?.(e?.code === "square-busy" ? "That square already has a next step planned, so this one can't go back. Change it in Lab Bench."
        : e?.code === "permission-denied" ? "Lab Bench didn't allow that change. Try it in Lab Bench." : "Couldn't save to Lab Bench. Check your connection.", "bad");
    } finally {
      setBusy((b) => { const n = { ...b }; delete n[it.key]; return n; });
    }
  };

  const Row = ({ it }) => (
    <div className="row" style={{ alignItems: "flex-start" }}>
      <input type="checkbox" checked={it.done} disabled={!!busy[it.key]} onChange={() => tick(it)} style={{ marginTop: 3 }}
        aria-label={`${it.done ? "Reopen" : "Finish"} in Lab Bench: ${it.text}`} />
      <div style={{ flex: 1, minWidth: 0 }}>
        <span className={it.done ? "done-text" : ""}>{it.text}</span>{it.urgent && !it.done && <> <Pill tone="bad">Urgent</Pill></>}
        <div className="muted" style={{ fontSize: "0.8125rem" }}>{it.from}{it.notes ? ` · ${it.notes}` : ""}</div>
      </div>
      {it.done ? <span className="muted" style={{ fontSize: "0.8125rem" }}>done {shortDate(it.doneOn)}</span>
        : it.time ? <Pill tone="neutral">{fmtTime(it.time)}</Pill>
        : it.date && it.date < today ? <Pill tone="bad">{shortDate(it.date)}</Pill> : null}
    </div>
  );

  if (!lab?.ready) return <p className="muted" style={{ fontSize: "0.875rem" }}>Loading your Lab Bench list…</p>;
  return (
    <div className="grid gap-1">
      {groups.length === 0 && <p className="muted" style={{ margin: "2px 0", fontSize: "0.875rem" }}>{days === 0 ? "Nothing due today in Lab Bench." : `Nothing on you in Lab Bench${days != null ? ` for the next ${days + 1} days` : ""}.`}{next && <> Next up: <strong>{next.text}</strong>, {shortDate(next.date)}.</>}</p>}
      {groups.map(([k, title, list]) => (
        <div key={k} className="mb-2">
          <h3 className="h3" style={{ margin: "6px 0 2px", color: k === "overdue" ? "var(--bad)" : k === "today" ? "var(--lab)" : undefined }}>
            {title} <span className="muted" style={{ fontWeight: 500 }}>({list.length})</span>
          </h3>
          {list.map((it) => <Row key={it.key} it={it} />)}
        </div>
      ))}
      {doneRecent.length > 0 && (
        <div>
          <button className="btn btn-ghost btn-sm" onClick={() => setShowDone(!showDone)}>{showDone ? "Hide" : "Show"} done this week ({doneRecent.length})</button>
          {showDone && doneRecent.map((it) => <Row key={it.key} it={it} />)}
        </div>
      )}
    </div>
  );
}
