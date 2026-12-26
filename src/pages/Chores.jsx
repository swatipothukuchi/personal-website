import { useMemo, useState } from "react";
import { themeOf } from "../lib/themes";
import { Plus, Pencil, Trash2, Check, Minus, Coins, ShoppingCart, ChevronLeft, ChevronRight } from "lucide-react";
import { PageHead, Empty, Pill, FormModal, Confirm, Section } from "../lib/ui";
import { addDays, daysUntil, shortDate, todayISO, weekStart, relDay, money } from "../lib/util";
import { calendarItems, nextDue, choreEvery, WeekGrid } from "../lib/calendar";
import ChorePause from "../lib/ChorePause";
import { addToShopping } from "./Groceries";

export const HOME_DEFAULTS = { quarters: 0, quartersLow: 24, quarterLog: [] };
const FIELDS = [
  { key: "name", label: "Chore", required: true, wide: true },
  { key: "everyDays", label: "Repeat every (days)", inputMode: "numeric", hint: "7 = weekly, 14 = every other week, 30 = monthly" },
  { key: "lastDone", label: "Last done", type: "date" },
  { key: "quarters", label: "Quarters each time (laundry)", inputMode: "numeric", hint: "Washer + dryer, e.g. 6 + 6 = 12. Leave blank if none." },
  { key: "notes", label: "Notes", type: "textarea", wide: true },
];
const BLANK = { name: "", everyDays: "7", lastDone: "", quarters: "", notes: "" };
const STARTERS = [
  { name: "Laundry", everyDays: "7", quarters: "12", notes: "Edit the quarters to match your machines." },
  { name: "Change bed sheets", everyDays: "14" },
  { name: "Clean bathroom", everyDays: "7" },
  { name: "Vacuum / sweep", everyDays: "7" },
  { name: "Take out trash and recycling", everyDays: "7" },
  { name: "Wipe down kitchen", everyDays: "7" },
  { name: "Clean out the fridge", everyDays: "30" },
  { name: "Water plants", everyDays: "7" },
];

export default function ChoresPage({ s, notify }) {
  const art = themeOf(s.look[0]).art;
  const [chores, api] = s.chores;
  const [food, fApi] = s.food;
  const [home, saveHome] = s.home;
  const today = todayISO();
  const [start, setStart] = useState(weekStart(today));
  const [editing, setEditing] = useState(null);
  const [confirm, setConfirm] = useState(null);
  const [setTo, setSetTo] = useState("");

  const q = Number(home.quarters) || 0;
  const low = Number(home.quartersLow) || 0;
  const laundry = chores.filter((c) => Number(c.quarters) > 0);
  const perLoad = laundry.length ? Math.max(...laundry.map((c) => Number(c.quarters))) : 0;
  const loadsLeft = perLoad ? Math.floor(q / perLoad) : null;

  const list = [...chores].sort((a, b) => nextDue(a).localeCompare(nextDue(b)) || a.name.localeCompare(b.name));
  const weekItems = useMemo(() => calendarItems({ chores }, start, addDays(start, 6)), [chores, start, home.chorePauses]); // eslint-disable-line react-hooks/exhaustive-deps

  const changeQuarters = (delta, why) => {
    const next = Math.max(0, q + delta);
    const log = [{ on: today, delta: next - q, why }, ...(home.quarterLog || [])].slice(0, 25);
    return saveHome({ quarters: next, quarterLog: log });
  };
  const done = async (c) => {
    const n = Number(c.quarters) || 0;
    await api.update(c.id, { lastDone: today, history: [today, ...(c.history || [])].slice(0, 30) }, n && q < n ? `${c.name} done, but you only had ${q} quarters logged.` : `${c.name} done. Next: ${shortDate(addDays(today, choreEvery(c)))}.`);
    if (n) await changeQuarters(-n, c.name);
  };
  const undo = (c) => {
    const [, ...rest] = c.history || [];
    api.update(c.id, { lastDone: rest[0] || "", history: rest });
    if (Number(c.quarters)) changeQuarters(Number(c.quarters), `undo ${c.name}`);
  };
  const save = async (v) => {
    const { id, createdAt, ...rest } = v;
    const ok = await (id ? api.update(id, rest, "Saved.") : api.add(rest, "Chore added."));
    if (ok) setEditing(null);
  };
  const buyQuarters = async () => {
    const n = await addToShopping(food, fApi, [{ name: "Quarters (roll of 40 = $10)", qty: "2 rolls", store: "Bank", buyBy: addDays(today, 3) }]);
    notify(n ? "Quarters added to your shopping list." : "Quarters are already on your shopping list.");
  };

  return (
    <>
      <PageHead title="Chores and laundry">
        <button className="btn btn-primary" onClick={() => setEditing(BLANK)}><Plus size={15} /> Add chore</button>
      </PageHead>

      <div className="grid gap-4 lg:grid-cols-3 mb-6 items-start">
        <div className="grid gap-4 lg:col-span-1 min-w-0">
        <section className="panel p-4" style={q <= low ? { borderColor: "var(--warn)" } : undefined}>
          <div className="flex items-center gap-2"><Coins size={18} style={{ color: "var(--warn)" }} /><h2 className="h2">Quarter stock</h2></div>
          <div className="flex items-baseline gap-2 mt-3">
            <span className="bignum">{q}</span><span className="muted">quarters · {money(q * 0.25)}</span>
          </div>
          <div className="muted mt-1" style={{ fontSize: "0.875rem" }}>
            {loadsLeft == null ? "Set quarters on your laundry chore to see loads left." : <>Enough for <strong style={{ color: "var(--ink)" }}>{loadsLeft} load{loadsLeft === 1 ? "" : "s"}</strong> ({perLoad} per load)</>}
          </div>
          {q <= low && <p style={{ color: "var(--warn)", fontSize: "0.875rem", fontWeight: 600, margin: "10px 0 0" }}>Running low. Time to get more.</p>}
          <div className="flex flex-wrap gap-1 mt-3">
            <button className="btn btn-sm" onClick={() => changeQuarters(40, "roll")}><Plus size={13} /> Roll (40)</button>
            <button className="btn btn-sm" onClick={() => changeQuarters(10, "added")}>+10</button>
            <button className="btn btn-sm" onClick={() => changeQuarters(-1, "used")} aria-label="Remove one quarter"><Minus size={13} /></button>
            <button className="btn btn-sm" onClick={buyQuarters}><ShoppingCart size={13} /> Add to shopping list</button>
          </div>
          <div className="flex gap-2 mt-3">
            <input className="inp" inputMode="numeric" placeholder="Counted them? Set exact" value={setTo} onChange={(e) => setSetTo(e.target.value)} aria-label="Set exact number of quarters" />
            <button className="btn" disabled={setTo === "" || isNaN(Number(setTo))} onClick={() => { changeQuarters(Math.round(Number(setTo)) - q, "counted"); setSetTo(""); }}>Set</button>
          </div>
          <label className="flex items-center gap-2 mt-3 muted" style={{ fontSize: "0.8125rem" }}>
            Warn me below
            <input className="inp" style={{ width: "5rem" }} inputMode="numeric" value={home.quartersLow} onChange={(e) => saveHome({ quartersLow: Number(e.target.value) || 0 })} aria-label="Low quarter warning level" />
            quarters
          </label>
          {(home.quarterLog || []).length > 0 && (
            <details className="mt-3" style={{ fontSize: "0.8125rem" }}>
              <summary className="muted" style={{ cursor: "pointer" }}>Recent changes</summary>
              <ul style={{ listStyle: "none", padding: 0, margin: "6px 0 0" }}>
                {home.quarterLog.slice(0, 10).map((l, i) => <li key={i} className="flex justify-between" style={{ padding: "2px 0" }}><span>{shortDate(l.on)} · {l.why}</span><span style={{ color: l.delta < 0 ? "var(--bad)" : "var(--good)" }}>{l.delta > 0 ? "+" : ""}{l.delta}</span></li>)}
              </ul>
            </details>
          )}
        </section>
        <img className="side-art hidden lg:block" src={art.chores} alt="" />
        </div>

        <div className="lg:col-span-2">
          <Section title="Chores" count={chores.length}>
            <div className="px-4 pt-3 pb-1"><ChorePause home={home} saveHome={saveHome} events={s.events[0]} /></div>
            {list.length === 0 ? (
              <Empty action={<button className="btn" onClick={async () => { for (const c of STARTERS) await api.add({ ...BLANK, ...c }); notify("Added a starter set. Edit or delete any of them."); }}><Plus size={15} /> Add a starter set (laundry, bathroom, sheets…)</button>}>
                No chores yet.
              </Empty>
            ) : (
              <table className="t"><tbody>{list.map((c) => {
                const due = nextDue(c);
                const n = daysUntil(due);
                return (
                  <tr key={c.id}>
                    <td>
                      <strong>{c.name}</strong>
                      <div className="muted" style={{ fontSize: "0.8125rem" }}>
                        {[`every ${choreEvery(c) === 7 ? "week" : choreEvery(c) === 14 ? "2 weeks" : `${choreEvery(c)} days`}`, c.lastDone ? `last done ${relDay(c.lastDone).toLowerCase()}` : "not done yet", Number(c.quarters) > 0 && `${c.quarters} quarters`].filter(Boolean).join(" · ")}
                      </div>
                    </td>
                    <td><Pill tone={n < 0 ? "bad" : n === 0 ? "warn" : n <= 2 ? "accent" : "neutral"}>{n < 0 ? `${-n}d overdue` : n === 0 ? "Due today" : `Due ${relDay(due).toLowerCase()}`}</Pill></td>
                    <td className="num" style={{ whiteSpace: "nowrap" }}>
                      <button className="btn btn-sm" onClick={() => done(c)}><Check size={13} /> Done</button>
                      {c.lastDone === today && <button className="btn btn-ghost btn-sm" onClick={() => undo(c)}>Undo</button>}
                      <button className="btn btn-ghost btn-sm" aria-label={`Edit ${c.name}`} onClick={() => setEditing({ ...BLANK, ...c })}><Pencil size={14} /></button>
                      <button className="btn btn-ghost btn-sm btn-danger" aria-label={`Delete ${c.name}`} onClick={() => setConfirm(c)}><Trash2 size={14} /></button>
                    </td>
                  </tr>
                );
              })}</tbody></table>
            )}
          </Section>
        </div>
      </div>

      {chores.length > 0 && (
        <section className="panel">
          <div className="flex items-center justify-between px-4 py-3" style={{ borderBottom: "1px solid var(--line)" }}>
            <h2 className="h2">Week of {shortDate(start)}</h2>
            <div className="flex gap-1">
              <button className="btn btn-sm" onClick={() => setStart(addDays(start, -7))} aria-label="Previous week"><ChevronLeft size={14} /></button>
              <button className="btn btn-sm" onClick={() => setStart(weekStart(today))}>This week</button>
              <button className="btn btn-sm" onClick={() => setStart(addDays(start, 7))} aria-label="Next week"><ChevronRight size={14} /></button>
            </div>
          </div>
          <WeekGrid items={weekItems} start={start} compact onItem={(it) => setEditing({ ...BLANK, ...it.ref })} />
        </section>
      )}

      {editing && <FormModal title={editing.id ? `Edit ${editing.name}` : "Add chore"} fields={FIELDS} initial={editing} onSave={save} onClose={() => setEditing(null)}
        validate={undefined} saveLabel={editing.id ? "Save" : "Add chore"} />}
      {confirm && <Confirm title={`Delete ${confirm.name}?`} body="It will stop showing up on your schedule." action="Delete"
        onConfirm={() => api.remove(confirm.id)} onClose={() => setConfirm(null)} />}
    </>
  );
}
