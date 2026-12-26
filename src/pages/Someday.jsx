import { useState } from "react";
import { Plus, Pencil, Trash2, Star } from "lucide-react";
import { PageHead, Empty, Pill, FormModal, Confirm, Checklist, Seg, opts, Pin } from "../lib/ui";

export const GOAL_CATS = ["Learn", "Make", "Health", "Travel", "Home", "People", "Career", "Other"];
const STATUSES = ["Someday", "Started", "Done"];
const FIELDS = [
  { key: "title", label: "What I want to do", required: true, wide: true },
  { key: "category", label: "Kind", type: "select", options: opts(GOAL_CATS) },
  { key: "status", label: "Status", type: "select", options: opts(STATUSES) },
  { key: "when", label: "Rough timing (optional)", placeholder: "this spring, after interviews, 2027…" },
  { key: "why", label: "Why I want to", type: "textarea", wide: true },
];
const BLANK = { title: "", category: "Learn", status: "Someday", when: "", why: "", steps: [], focus: false };

export default function SomedayPage({ s }) {
  const [goals, api] = s.goals;
  const [show, setShow] = useState("Open");
  const [cat, setCat] = useState("All");
  const [editing, setEditing] = useState(null);
  const [confirm, setConfirm] = useState(null);

  const list = goals
    .filter((g) => (show === "Open" ? (g.status || "Someday") !== "Done" : show === "Focus" ? g.focus && g.status !== "Done" : g.status === "Done"))
    .filter((g) => cat === "All" || (g.category || "Other") === cat)
    .sort((a, b) => (b.focus ? 1 : 0) - (a.focus ? 1 : 0) || (a.status === "Started" ? -1 : 0) - (b.status === "Started" ? -1 : 0) || a.title.localeCompare(b.title));
  const focusCount = goals.filter((g) => g.focus && g.status !== "Done").length;

  const save = async (v) => {
    const { id, createdAt, ...rest } = v;
    const ok = await (id ? api.update(id, rest, "Saved.") : api.add(rest, "Added to your list."));
    if (ok) setEditing(null);
  };

  const balloon = <Pin src="/art/shared/someday.jpg" tilt="2deg" className="pin-card" />;

  return (
    <>
      <PageHead title="Someday list">
        <button className="btn btn-primary" onClick={() => setEditing(BLANK)}><Plus size={15} /> Add something</button>
      </PageHead>
      <div className="flex flex-wrap items-center gap-3 mb-4">
        <Seg value={show} onChange={setShow} label="Show" options={[
          { value: "Open", label: `Not done (${goals.filter((g) => g.status !== "Done").length})` },
          { value: "Focus", label: `Starred (${focusCount})` },
          { value: "Done", label: `Done (${goals.filter((g) => g.status === "Done").length})` },
        ]} />
        <select className="inp" style={{ width: "auto" }} value={cat} onChange={(e) => setCat(e.target.value)} aria-label="Kind">
          {["All", ...GOAL_CATS].map((c) => <option key={c}>{c}</option>)}
        </select>
      </div>

      {list.length === 0 ? (
        <section className="panel"><Empty action={!goals.length && <button className="btn" onClick={() => setEditing(BLANK)}><Plus size={15} /> Add the first one</button>}>
          {goals.length ? "Nothing here." : "Nothing yet. Learn an instrument? Run a half marathon? Visit Japan? Write it down."}
        </Empty></section>
      ) : (
        <div className="card-grid">
          {list.map((g) => {
            const steps = g.steps || [];
            const done = steps.filter((x) => x.done).length;
            return (
              <section key={g.id} className="panel p-4 flex flex-col gap-2" style={g.focus ? { borderColor: "var(--accent)" } : undefined}>
                <div className="flex items-start justify-between gap-2">
                  <h2 className="h2" style={{ textDecoration: g.status === "Done" ? "line-through" : "none" }}>{g.title}</h2>
                  <button className="btn btn-ghost btn-sm" aria-label={g.focus ? "Unstar" : "Star: show on Today"} title={g.focus ? "Unstar" : "Star: show on Today"} onClick={() => api.update(g.id, { focus: !g.focus })}>
                    <Star size={15} fill={g.focus ? "currentColor" : "none"} style={{ color: g.focus ? "var(--accent)" : undefined }} />
                  </button>
                </div>
                <div className="flex flex-wrap gap-1">
                  <Pill>{g.category || "Other"}</Pill>
                  {g.status === "Started" && <Pill tone="accent">Started</Pill>}
                  {g.status === "Done" && <Pill tone="good">Done</Pill>}
                  {g.when && <Pill tone="info">{g.when}</Pill>}
                  {steps.length > 0 && <Pill>{done}/{steps.length} steps</Pill>}
                </div>
                {g.why && <p className="muted" style={{ margin: 0, fontSize: "0.875rem", whiteSpace: "pre-wrap" }}>{g.why}</p>}
                <Checklist items={steps} compact placeholder="Next small step" onChange={(next) => api.update(g.id, {
                  steps: next, status: g.status === "Someday" && next.some((x) => x.done) ? "Started" : g.status,
                })} />
                <div className="flex gap-1 mt-auto pt-1">
                  {g.status !== "Done"
                    ? <button className="btn btn-sm" onClick={() => api.update(g.id, { status: "Done", focus: false }, "Nice. Marked done.")}>Did it</button>
                    : <button className="btn btn-sm" onClick={() => api.update(g.id, { status: "Started" })}>Reopen</button>}
                  <button className="btn btn-ghost btn-sm" aria-label={`Edit ${g.title}`} onClick={() => setEditing({ ...BLANK, ...g })}><Pencil size={14} /></button>
                  <button className="btn btn-ghost btn-sm btn-danger" aria-label={`Delete ${g.title}`} onClick={() => setConfirm(g)}><Trash2 size={14} /></button>
                </div>
              </section>
            );
          })}
          {balloon}
        </div>
      )}
      {list.length === 0 && balloon}

      {editing && <FormModal title={editing.id ? "Edit" : "Add to your someday list"} fields={FIELDS} initial={editing} onSave={save} onClose={() => setEditing(null)} saveLabel={editing.id ? "Save" : "Add"} />}
      {confirm && <Confirm title={`Delete "${confirm.title}"?`} body="It will be removed from your list." action="Delete" onConfirm={() => api.remove(confirm.id)} onClose={() => setConfirm(null)} />}
    </>
  );
}
