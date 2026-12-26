import { useEffect, useState } from "react";
import { themeOf } from "../lib/themes";
import { Plus, Pencil, Trash2, ExternalLink, Users, Check } from "lucide-react";
import { PageHead, Empty, Pill, FormModal, Confirm, Checklist, Seg, opts, Pin, Modal } from "../lib/ui";
import GradFlow from "../lib/GradFlow";
import { daysUntil, longDate, shortDate, relDay, tid, ISO } from "../lib/util";

export const STATUSES = ["Submitted", "Interview invite", "Interview scheduled", "Interviewed", "Accepted", "Waitlisted", "Rejected", "Withdrawn"];
export const STATUS_TONE = {
  Submitted: "neutral", "Interview invite": "warn", "Interview scheduled": "accent", Interviewed: "info",
  Accepted: "good", Waitlisted: "warn", Rejected: "bad", Withdrawn: "neutral",
};
const GROUPS = { Waiting: ["Submitted"], Interviews: ["Interview invite", "Interview scheduled", "Interviewed"], Decisions: ["Accepted", "Waitlisted", "Rejected", "Withdrawn"] };
const FIELDS = [
  { key: "school", label: "School", required: true },
  { key: "program", label: "Program", placeholder: "PhD, Biological and Biomedical Sciences" },
  { key: "status", label: "Status", type: "select", options: opts(STATUSES) },
  { key: "submittedOn", label: "Submitted on", type: "date" },
  { key: "interviewDate", label: "Interview date", type: "date" },
  { key: "interviewTime", label: "Interview time", placeholder: "10:00 AM ET" },
  { key: "interviewFormat", label: "Format", type: "select", options: opts(["", "Virtual", "In person", "Hybrid"]) },
  { key: "decisionBy", label: "Decision expected by", type: "date" },
  { key: "portal", label: "Application portal link", wide: true, placeholder: "https://…" },
  { key: "notes", label: "Notes", type: "textarea", wide: true, placeholder: "Contacts, travel reimbursement, impressions after the interview…" },
];
const BLANK = { school: "", program: "", status: "Submitted", submittedOn: "", interviewDate: "", interviewTime: "", interviewFormat: "", decisionBy: "", portal: "", faculty: "", notes: "", todos: [] };
// the steps the old "Add interview prep steps" button filled in; untouched ones get cleared out
const OLD_PREP = new Set(["Re-read my statement of purpose for this school", "Read 2–3 recent papers from each faculty member", "Write questions to ask faculty and students", "Practice my 2-minute research summary", "Plan outfit / test camera and mic", "Send thank-you emails after"]);
const PREP_NOTES = [
  { key: "pitch", label: "My research in two minutes", placeholder: "What I did, why it mattered, what I found, what I want to do next." },
  { key: "why", label: "Why grad school, why now", placeholder: "" },
  { key: "stories", label: "Stories to have ready", placeholder: "A failed experiment and what I learned. Working through a disagreement. Leading something." },
  { key: "ask", label: "Questions to ask", placeholder: "Mentoring style, lab size, funding, rotation structure, where people end up…" },
];

/** One faculty member: who they are, whether you picked them, and your notes. Saves when you click away. */
function FacultyCard({ f, onSave, onDelete }) {
  const [v, setV] = useState(f);
  useEffect(() => setV(f), [f]);
  const blur = (k) => () => v[k] !== f[k] && onSave({ ...f, [k]: v[k] });
  const set = (k) => (e) => setV({ ...v, [k]: e.target.value });
  return (
    <div className={`faculty-card ${f.picked ? "is-picked" : ""}`}>
      <div className="flex items-center gap-2">
        <input className="inp faculty-name" value={v.name} onChange={set("name")} onBlur={blur("name")} placeholder="Name" aria-label="Faculty name" />
        <button className={`btn btn-sm shrink-0 ${f.picked ? "btn-primary" : ""}`} onClick={() => onSave({ ...f, picked: !f.picked })} aria-pressed={!!f.picked}
          title={f.picked ? "You picked them to interview with" : "Mark that you picked them to interview with"}>{f.picked ? <><Check size={13} /> Interviewing</> : "Pick"}</button>
        <button className="btn btn-ghost btn-sm btn-danger shrink-0" onClick={onDelete} aria-label={`Remove ${f.name || "this person"}`}><Trash2 size={14} /></button>
      </div>
      <div className="grid gap-2 mt-2 faculty-meta">
        <input className="inp" value={v.lab || ""} onChange={set("lab")} onBlur={blur("lab")} placeholder="What they work on" aria-label="Research" />
        <input className="inp" value={v.when || ""} onChange={set("when")} onBlur={blur("when")} placeholder="Interview slot (Tue 2:30)" aria-label="Interview time" />
      </div>
      <textarea className="inp mt-2" rows={4} value={v.notes || ""} onChange={set("notes")} onBlur={blur("notes")} aria-label="Notes"
        placeholder="Papers to read, questions to ask, how it went, would I want to rotate here…" />
    </div>
  );
}

function FacultyModal({ p, api, onClose }) {
  const people = p.people || [];
  const put = (list, msg) => api.update(p.id, { people: list }, msg);
  const add = () => put([...people, { id: tid(), name: "", lab: "", when: "", notes: "", picked: false }]);
  const fromList = () => put([...people, ...String(p.faculty || "").split(/\n+/).map((l) => l.trim()).filter(Boolean).map((l) => {
    const [name, ...rest] = l.split(/\s*[,–—-]\s+/);
    return { id: tid(), name: name.trim(), lab: rest.join(", "), when: "", notes: "", picked: false };
  })], "Made a card for each name.");
  const picked = people.filter((f) => f.picked).length;
  const sorted = [...people].sort((a, b) => (b.picked ? 1 : 0) - (a.picked ? 1 : 0));
  return (
    <Modal title={`${p.school}: faculty`} onClose={onClose} width={720}>
      <div className="flex items-center justify-between gap-2 mb-3 flex-wrap">
        <span className="muted" style={{ fontSize: "0.875rem" }}>{people.length ? `${people.length} ${people.length === 1 ? "person" : "people"} · ${picked} picked to interview with` : "Add the faculty you might interview with."}</span>
        <button className="btn btn-primary btn-sm" onClick={add}><Plus size={14} /> Add faculty</button>
      </div>
      {!people.length && p.faculty && (
        <div className="panel p-3 mb-3" style={{ background: "color-mix(in srgb, var(--accent) 6%, transparent)" }}>
          <div className="rich muted" style={{ fontSize: "0.875rem" }}>{p.faculty}</div>
          <button className="btn btn-sm mt-2" onClick={fromList}><Users size={13} /> Make a card for each line</button>
        </div>
      )}
      <div className="grid gap-3">
        {sorted.map((f) => <FacultyCard key={f.id} f={f} onSave={(nf) => put(people.map((x) => (x.id === f.id ? nf : x)))} onDelete={() => put(people.filter((x) => x.id !== f.id), "Removed.")} />)}
      </div>
    </Modal>
  );
}

function PrepNote({ k, label, placeholder, value, save }) {
  const [v, setV] = useState(value || "");
  useEffect(() => setV(value || ""), [value]);
  return (
    <label>
      <span className="lbl">{label}</span>
      <textarea className="inp" rows={4} value={v} placeholder={placeholder} onChange={(e) => setV(e.target.value)} onBlur={() => v !== (value || "") && save({ [k]: v }, "Saved.")} />
    </label>
  );
}

export default function GradPage({ s }) {
  const [programs, api] = s.programs;
  const [notes, saveNotes] = s.gradschool;
  const [group, setGroup] = useState("All");
  const [editing, setEditing] = useState(null);
  const [confirm, setConfirm] = useState(null);
  const [facultyOf, setFacultyOf] = useState(null);
  const facultyProg = programs.find((p) => p.id === facultyOf);

  // clear out the auto-added prep steps you never checked off or changed
  useEffect(() => {
    programs.forEach((p) => {
      const todos = p.todos || [];
      const keep = todos.filter((t) => t.done || t.due || !OLD_PREP.has(t.text));
      if (keep.length !== todos.length) api.update(p.id, { todos: keep });
    });
  }, [programs.length]); // eslint-disable-line react-hooks/exhaustive-deps

  const inGroup = (p) => group === "All" || GROUPS[group].includes(p.status || "Submitted");
  const list = programs.filter(inGroup).sort((a, b) =>
    STATUSES.indexOf(a.status || "Submitted") - STATUSES.indexOf(b.status || "Submitted") || (a.interviewDate || "9999").localeCompare(b.interviewDate || "9999") || a.school.localeCompare(b.school));
  const upcoming = programs.filter((p) => ISO.test(p.interviewDate || "") && daysUntil(p.interviewDate) >= 0).sort((a, b) => a.interviewDate.localeCompare(b.interviewDate));
  const count = (g) => programs.filter((p) => GROUPS[g].includes(p.status || "Submitted")).length;

  const save = async (v) => {
    const { id, createdAt, ...rest } = v;
    if (ISO.test(rest.interviewDate || "") && ["Submitted", "Interview invite"].includes(rest.status)) rest.status = "Interview scheduled";
    const ok = await (id ? api.update(id, rest, "Saved.") : api.add(rest, "Program added."));
    if (ok) setEditing(null);
  };

  return (
    <>
      <PageHead title="Grad school">
        <button className="btn btn-primary" onClick={() => setEditing(BLANK)}><Plus size={15} /> Add program</button>
      </PageHead>

      <div className="mb-4" style={{ containerType: "inline-size" }}><div className="beside-tiles">
        <div className="grid gap-3 grid-cols-2 content-start">
        {[["Applied", programs.length, "neutral"], ["Waiting to hear", count("Waiting"), "neutral"], ["Interviews", count("Interviews"), "accent"], ["Accepted", programs.filter((p) => p.status === "Accepted").length, "good"]].map(([l, n, t]) => (
          <div key={l} className="panel tile" style={{ cursor: "default" }}><span className="tile-l">{l}</span><span className="tile-n" style={{ color: t === "neutral" ? undefined : `var(--${t})` }}>{n}</span></div>
        ))}
        </div>
        <Pin src={themeOf(s.look[0]).art.grad} tilt="-2.5deg" />
      </div></div>

      {programs.length > 0 && (
        <section className="panel p-4 mb-4">
          <h2 className="h2">Where your applications went</h2>
          <p className="muted" style={{ margin: "2px 0 12px", fontSize: "0.875rem" }}>From applying, to an interview or not, to how it turned out. Hover a band to see which schools.</p>
          <GradFlow programs={programs} />
        </section>
      )}

      {upcoming.length > 0 && (
        <section className="panel mb-4">
          <div className="px-4 py-3" style={{ borderBottom: "1px solid var(--line)" }}><h2 className="h2">Upcoming interviews</h2></div>
          <table className="t"><tbody>{upcoming.map((p) => {
            const todos = p.todos || [];
            const left = todos.filter((t) => !t.done).length;
            return (
              <tr key={p.id}>
                <td><strong>{p.school}</strong><div className="muted" style={{ fontSize: "0.8125rem" }}>{[p.program, p.interviewFormat].filter(Boolean).join(" · ")}</div></td>
                <td>{longDate(p.interviewDate)}{p.interviewTime && <span className="muted"> · {p.interviewTime}</span>}</td>
                <td><Pill tone={daysUntil(p.interviewDate) <= 3 ? "warn" : "accent"}>{relDay(p.interviewDate)}</Pill></td>
                <td className="muted" style={{ fontSize: "0.8125rem" }}>{todos.length ? (left ? `${left} prep step${left > 1 ? "s" : ""} left` : "Prep done") : "No prep list yet"}</td>
              </tr>
            );
          })}</tbody></table>
        </section>
      )}

      <div className="mb-3">
        <Seg value={group} onChange={setGroup} label="Show"
          options={[{ value: "All", label: `All (${programs.length})` }, ...Object.keys(GROUPS).map((g) => ({ value: g, label: `${g} (${count(g)})` }))]} />
      </div>

      {list.length === 0 ? (
        <section className="panel mb-6"><Empty action={!programs.length && <button className="btn" onClick={() => setEditing(BLANK)}><Plus size={15} /> Add the first program you applied to</button>}>
          {programs.length ? "Nothing in this group." : "No programs yet."}
        </Empty></section>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2 mb-6">
          {list.map((p) => (
            <section key={p.id} className="panel p-4">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <h2 className="h2"><button className="link-btn" onClick={() => setFacultyOf(p.id)} title="Faculty and notes">{p.school}</button></h2>
                  {p.program && <div className="muted" style={{ fontSize: "0.875rem" }}>{p.program}</div>}
                </div>
                <div className="flex items-center gap-1">
                  <select className="inp" style={{ width: "auto", padding: "3px 6px", fontSize: "0.8125rem", color: `var(--${STATUS_TONE[p.status || "Submitted"] === "neutral" ? "muted" : STATUS_TONE[p.status || "Submitted"]})`, fontWeight: 600 }}
                    value={p.status || "Submitted"} onChange={(e) => api.update(p.id, { status: e.target.value }, `${p.school}: ${e.target.value}`)} aria-label={`Status for ${p.school}`}>
                    {STATUSES.map((x) => <option key={x}>{x}</option>)}
                  </select>
                  <button className="btn btn-ghost btn-sm" aria-label={`Edit ${p.school}`} onClick={() => setEditing({ ...BLANK, ...p })}><Pencil size={14} /></button>
                  <button className="btn btn-ghost btn-sm btn-danger" aria-label={`Delete ${p.school}`} onClick={() => setConfirm(p)}><Trash2 size={14} /></button>
                </div>
              </div>
              <div className="flex flex-wrap gap-2 mt-2" style={{ fontSize: "0.8125rem" }}>
                {p.submittedOn && <Pill>Submitted {shortDate(p.submittedOn)}</Pill>}
                {p.interviewDate && <Pill tone="accent">Interview {shortDate(p.interviewDate)}{p.interviewTime ? ` · ${p.interviewTime}` : ""}</Pill>}
                {p.decisionBy && <Pill tone="info">Decision by {shortDate(p.decisionBy)}</Pill>}
                {p.portal && <a className="btn btn-sm" href={p.portal} target="_blank" rel="noreferrer"><ExternalLink size={12} /> Portal</a>}
              </div>
              {(() => {
                const ppl = p.people || [];
                const picked = ppl.filter((f) => f.picked);
                return (
                  <button className="faculty-strip mt-3" onClick={() => setFacultyOf(p.id)}>
                    <Users size={14} aria-hidden="true" />
                    <span className="min-w-0">
                      <strong>Faculty</strong>
                      <span className="muted"> · {ppl.length ? (picked.length ? `Interviewing with ${picked.map((f) => f.name || "someone").join(", ")}` : ppl.map((f) => f.name).filter(Boolean).join(", ")) : p.faculty ? "Turn your list into cards" : "Add who you'd interview with"}</span>
                    </span>
                  </button>
                );
              })()}
              {p.notes && <div className="rich muted mt-2" style={{ fontSize: "0.875rem" }}>{p.notes}</div>}
              <h3 className="h3 mt-3">To do</h3>
              <Checklist items={p.todos || []} dates onChange={(todos) => api.update(p.id, { todos })} placeholder="Add a step (email PI, book travel…)" />
            </section>
          ))}
        </div>
      )}


      <section className="panel p-4">
        <h2 className="h2">Interview prep notes</h2>
        <p className="muted" style={{ margin: "2px 0 12px", fontSize: "0.875rem" }}>Answers you'll reuse at every interview. Saves when you click away.</p>
        <div className="grid gap-3 md:grid-cols-2">
          {PREP_NOTES.map((n) => <PrepNote key={n.key} k={n.key} label={n.label} placeholder={n.placeholder} value={notes[n.key]} save={saveNotes} />)}
        </div>
      </section>

      {editing && <FormModal title={editing.id ? `Edit ${editing.school}` : "Add program"} fields={FIELDS} initial={editing} onSave={save} onClose={() => setEditing(null)} saveLabel={editing.id ? "Save" : "Add program"} />}
      {facultyProg && <FacultyModal p={facultyProg} api={api} onClose={() => setFacultyOf(null)} />}
      {confirm && <Confirm title={`Delete ${confirm.school}?`} body="This program and its to-do list will be removed." action="Delete"
        onConfirm={() => api.remove(confirm.id, "Deleted.")} onClose={() => setConfirm(null)} />}
    </>
  );
}
