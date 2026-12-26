import { useState } from "react";
import { Plus, ChevronRight, Trash2 } from "lucide-react";
import { Checklist, Pill } from "./ui";
import { daysUntil, dueTone, shortDate, todayISO } from "./util";

const byDue = (a, b) => (a.due || "9999").localeCompare(b.due || "9999") || (a.order || 0) - (b.order || 0);

/** Bigger to-dos, each with its own steps. Dates show on the calendar and My day. */
export default function Tasks({ tasks, api }) {
  const [text, setText] = useState("");
  const [due, setDue] = useState("");
  const [open, setOpen] = useState(null);
  const [showDone, setShowDone] = useState(false);
  const add = async () => {
    const t = text.trim();
    if (!t) return;
    const id = await api.add({ title: t, due, steps: [], notes: "", done: false, order: Date.now() });
    setText(""); setDue(""); if (id) setOpen(id);
  };
  const live = tasks.filter((t) => !t.done).sort(byDue);
  const done = tasks.filter((t) => t.done).sort((a, b) => (b.doneOn || "").localeCompare(a.doneOn || ""));

  return (
    <section className="panel p-4">
      <h2 className="h2 mb-2">Tasks</h2>
      <form className="flex gap-2 mb-2" onSubmit={(e) => { e.preventDefault(); add(); }}>
        <input className="inp" style={{ flex: 1, minWidth: 0 }} placeholder="Add a task, like Finish SOP" value={text} onChange={(e) => setText(e.target.value)} aria-label="New task" />
        <input className="inp" type="date" style={{ width: "9.5rem" }} value={due} onChange={(e) => setDue(e.target.value)} aria-label="Due (optional)" />
        <button className="btn btn-primary" disabled={!text.trim()} aria-label="Add task"><Plus size={14} /></button>
      </form>
      {live.length === 0 && <p className="muted" style={{ fontSize: "0.875rem", margin: "4px 0" }}>No tasks. Add one and break it into steps.</p>}
      <ul className="task-list">
        {live.map((t) => <Task key={t.id} t={t} api={api} open={open === t.id} onToggle={() => setOpen(open === t.id ? null : t.id)} />)}
      </ul>
      {done.length > 0 && (
        <>
          <button className="linkish muted mt-2" style={{ fontSize: "0.8125rem" }} onClick={() => setShowDone(!showDone)}>{showDone ? "Hide" : "Show"} {done.length} done</button>
          {showDone && <ul className="task-list is-done">{done.map((t) => <Task key={t.id} t={t} api={api} open={open === t.id} onToggle={() => setOpen(open === t.id ? null : t.id)} />)}</ul>}
        </>
      )}
    </section>
  );
}

function Task({ t, api, open, onToggle }) {
  const steps = t.steps || [];
  const left = steps.filter((x) => !x.done);
  const next = left.sort(byDue)[0];
  const pct = steps.length ? Math.round(((steps.length - left.length) / steps.length) * 100) : 0;
  const finish = () => api.update(t.id, { done: !t.done, doneOn: t.done ? "" : todayISO() });
  return (
    <li className={`task${open ? " is-open" : ""}`}>
      <div className="task-head">
        <input type="checkbox" checked={!!t.done} onChange={finish} aria-label={`${t.done ? "Reopen" : "Finish"}: ${t.title}`} />
        <button className="task-title linkish" onClick={onToggle} aria-expanded={open}>
          <ChevronRight size={14} className="task-chev" />
          <span style={{ flex: 1, minWidth: 0 }}>
            <span className="task-name">{t.title}</span>
            {!open && next && <span className="muted task-next">Next: {next.text}</span>}
          </span>
        </button>
        {steps.length > 0 && <span className="task-count muted" title={`${steps.length - left.length} of ${steps.length} steps done`}>{steps.length - left.length}/{steps.length}</span>}
        {!t.done && t.due && <Pill tone={dueTone(t.due)}>{daysUntil(t.due) < 0 ? "Overdue" : "By"} {shortDate(t.due)}</Pill>}
      </div>
      {steps.length > 0 && <div className="task-bar"><span style={{ width: `${pct}%` }} /></div>}
      {open && (
        <div className="task-body">
          <Checklist items={steps} dates compact placeholder="Add a step" onChange={(v) => api.update(t.id, { steps: v })} />
          <textarea className="inp mt-2" rows={2} defaultValue={t.notes || ""} placeholder="Notes: what needs to be done, links, who to ask…" aria-label="Notes"
            onBlur={(e) => e.target.value !== (t.notes || "") && api.update(t.id, { notes: e.target.value })} />
          <div className="flex flex-wrap items-center gap-2 mt-2">
            <input className="inp inp-sm" defaultValue={t.title} aria-label="Task name" style={{ flex: 1, minWidth: "10rem" }} onBlur={(e) => e.target.value.trim() && e.target.value.trim() !== t.title && api.update(t.id, { title: e.target.value.trim() })} />
            <label className="flex items-center gap-1 muted" style={{ fontSize: "0.8125rem" }}>Due
              <input className="inp inp-sm" type="date" value={t.due || ""} onChange={(e) => api.update(t.id, { due: e.target.value })} aria-label="Due date" /></label>
            <button className="btn btn-ghost btn-sm" onClick={() => window.confirm(`Delete "${t.title}" and its steps?`) && api.remove(t.id)}><Trash2 size={13} /> Delete</button>
          </div>
        </div>
      )}
    </li>
  );
}
