import { useState } from "react";
import { Plus, X } from "lucide-react";
import { Pill, Toggle } from "./ui";
import { daysUntil, shortDate, dueTone, todayISO } from "./util";

export const DEFAULT_AREAS = ["experiments", "analysis", "writing", "reading", "classes", "admin", "other"];
export const areaOf = (t) => (t.area || "other").trim().toLowerCase() || "other";

/** Work to-dos laid out like the Notion page: a "due" toggle first, then one toggle per area. */
export default function WorkTodos({ todos, api, openAreas = true }) {
  const [text, setText] = useState("");
  const [area, setArea] = useState("");
  const [due, setDue] = useState("");
  const open = todos.filter((t) => !t.done);
  const done = todos.filter((t) => t.done).sort((a, b) => (b.doneOn || "").localeCompare(a.doneOn || ""));
  const dated = open.filter((t) => t.due).sort((a, b) => a.due.localeCompare(b.due));
  const areas = [...new Set(open.filter((t) => !t.due).map(areaOf))].sort((a, b) => (a === "other") - (b === "other") || a.localeCompare(b));
  const known = [...new Set([...todos.map(areaOf), ...DEFAULT_AREAS])];

  const add = async () => {
    if (!text.trim()) return;
    await api.add({ text: text.trim(), area: area.trim().toLowerCase(), due, done: false });
    setText(""); setDue("");
  };
  const toggle = (t) => api.update(t.id, { done: !t.done, doneOn: t.done ? "" : todayISO() });
  const Row = ({ t, showArea }) => (
    <div className="row">
      <input type="checkbox" checked={!!t.done} onChange={() => toggle(t)} aria-label={`${t.done ? "Reopen" : "Finish"}: ${t.text}`} />
      <span style={{ flex: 1 }} className={t.done ? "done-text" : ""}>{t.text}{showArea && <span className="muted" style={{ fontSize: "0.8125rem" }}> · {areaOf(t)}</span>}</span>
      {!t.done && t.due && <Pill tone={dueTone(t.due, 2)}>{daysUntil(t.due) < 0 ? "overdue" : shortDate(t.due)}</Pill>}
      <button className="btn btn-ghost btn-sm x" style={{ padding: "0 4px" }} aria-label={`Delete ${t.text}`} onClick={() => api.remove(t.id)}><X size={13} /></button>
    </div>
  );

  return (
    <div className="grid gap-1">
      {dated.length > 0 && <Toggle defaultOpen label={<strong>due</strong>}>{dated.map((t) => <Row key={t.id} t={t} showArea />)}</Toggle>}
      {areas.map((a) => (
        <Toggle key={a} defaultOpen={openAreas} label={<strong>{a} <span className="muted" style={{ fontWeight: 600 }}>{open.filter((t) => !t.due && areaOf(t) === a).length}</span></strong>}>
          {open.filter((t) => !t.due && areaOf(t) === a).map((t) => <Row key={t.id} t={t} />)}
        </Toggle>
      ))}
      {open.length === 0 && <p className="muted" style={{ margin: "2px 0", fontSize: "0.875rem" }}>Nothing on your list.</p>}
      <div className="flex flex-wrap gap-2 mt-2">
        <input className="inp" style={{ flex: "2 1 12rem" }} placeholder="Add a work to-do" value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === "Enter" && add()} aria-label="New work to-do" />
        <input className="inp" style={{ flex: "1 1 7rem" }} list="work-areas" placeholder="area" value={area} onChange={(e) => setArea(e.target.value)} onKeyDown={(e) => e.key === "Enter" && add()} aria-label="Area" />
        <datalist id="work-areas">{known.map((a) => <option key={a} value={a} />)}</datalist>
        <input className="inp" type="date" style={{ width: "9.5rem" }} value={due} onChange={(e) => setDue(e.target.value)} aria-label="Due (optional)" title="Due (optional)" />
        <button className="btn" onClick={add} disabled={!text.trim()}><Plus size={14} /> Add</button>
      </div>
      {done.length > 0 && <div className="mt-2"><Toggle label={<span className="muted">done ({done.length})</span>}>{done.slice(0, 30).map((t) => <Row key={t.id} t={t} showArea />)}</Toggle></div>}
    </div>
  );
}
