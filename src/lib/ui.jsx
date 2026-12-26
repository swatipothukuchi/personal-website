import { useEffect, useState } from "react";
import { Plus, X } from "lucide-react";
import { daysUntil, shortDate, dueTone, todayISO, tid } from "./util";

export const Pill = ({ tone = "neutral", children }) => <span className={`pill pill-${tone}`}>{children}</span>;

export const PAGE_ICONS = {
  Today: "☀️", "Calendar and travel": "🗓️", Work: "🧪", "Groceries and fridge": "🥕", Recipes: "🍳",
  "Chores and laundry": "🧺", "Grad school": "🎓", Finances: "🐷", "Someday list": "🌱", Notes: "🗒️", "Settings and backup": "⚙️", "Settings and look": "⚙️",
};

/** A wide strip of one of the illustrations. pos is the CSS background-position; ratio (e.g. "2.4 / 1") keeps the picture's shape instead of a fixed height. */
export function Banner({ src, pos = "center", height = 150, ratio, children }) {
  const size = ratio ? { aspectRatio: ratio, maxHeight: "24rem", width: "100%" } : { height };
  return <div className="banner" style={{ ...size, backgroundImage: `url(${src})`, backgroundPosition: pos }}>{children}</div>;
}

/**
 * A polaroid with no words, set beside a block of the page (tiles, a list) so it fills the space next to it.
 * wide: a landscape picture (4:3 instead of 4:5). tilt: e.g. "-3deg".
 */
export function Pin({ src, pos, wide, tilt, caption, className = "" }) {
  if (!src) return null;
  return (
    <figure className={`polaroid pin ${wide ? "wide" : ""} ${className} no-print`} style={tilt ? { "--tilt": tilt } : undefined}>
      <img src={src} alt="" style={pos ? { objectPosition: pos } : undefined} />
      {caption && <figcaption>{caption}</figcaption>}
    </figure>
  );
}

/**
 * photo: a picture pinned beside the title like a polaroid, with an optional handwritten caption.
 * photos: two pictures pinned together, as [{ src, caption }].
 */
export function PageHead({ title, sub, icon, art, artPos, artHeight, artRatio, photo, photoCaption, photos, children }) {
  const pics = (photos || []).filter((x) => x.src);
  const pinned = pics.length > 1 ? (
    <div className="polaroid-pair no-print">{pics.map((x) => <figure key={x.src} className="polaroid"><img src={x.src} alt="" />{x.caption && <figcaption>{x.caption}</figcaption>}</figure>)}</div>
  ) : photo || pics[0] ? (
    <figure className="polaroid no-print"><img src={photo || pics[0].src} alt="" />{(photoCaption || pics[0]?.caption) && <figcaption>{photoCaption || pics[0].caption}</figcaption>}</figure>
  ) : null;
  const emo = icon;
  const head = (
    <div className="flex flex-wrap items-end justify-between gap-3 mb-6 mt-2" style={pinned ? { flex: "1 1 18rem", minWidth: 0, marginBottom: 0 } : undefined}>
      <div style={{ maxWidth: "43.75rem" }}>
        {emo && <span className="page-icon" aria-hidden="true">{emo}</span>}
        <h1 className="h1">{title}</h1>
        {sub && <p className="muted" style={{ margin: "6px 0 0" }}>{sub}</p>}
      </div>
      <div className="flex flex-wrap gap-2 no-print">{children}</div>
    </div>
  );
  return (
    <>
    {art && <Banner src={art} pos={artPos} height={artHeight} ratio={artRatio} />}
    {pinned ? <div className="ph-photo-row mb-6">{head}{pinned}</div> : head}
    </>
  );
}

/** Notion-style toggle: a small triangle that shows or hides what's inside. */
export function Toggle({ label, children, defaultOpen = false, open: openProp, onOpen, right }) {
  const [openState, setOpen] = useState(defaultOpen);
  const open = openProp ?? openState;
  const set = (v) => (onOpen ? onOpen(v) : setOpen(v));
  return (
    <div>
      <div className="flex items-center gap-2">
        <button className="tog" aria-expanded={open} onClick={() => set(!open)}><span className="tri" aria-hidden="true">▶</span>{label}</button>
        {right}
      </div>
      {open && <div style={{ paddingLeft: "1.1rem" }}>{children}</div>}
    </div>
  );
}

export function Callout({ icon = "💡", children, style }) {
  return <div className="callout" style={style}><span aria-hidden="true">{icon}</span><div style={{ flex: 1, minWidth: 0 }}>{children}</div></div>;
}

export function Empty({ children, action }) {
  return (
    <div className="p-8 text-center">
      <p className="muted" style={{ margin: 0 }}>{children}</p>
      {action && <div className="mt-3">{action}</div>}
    </div>
  );
}

export function Section({ title, count, action, children }) {
  return (
    <section className="panel">
      <div className="flex items-center justify-between px-4 py-3" style={{ borderBottom: "1px solid var(--line)" }}>
        <h2 className="h2">
          {title} {count != null && <span className="muted" style={{ fontWeight: 500 }}>({count})</span>}
        </h2>
        {action}
      </div>
      {children}
    </section>
  );
}

export function Modal({ title, onClose, children, width = 560 }) {
  useEffect(() => {
    const h = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [onClose]);
  return (
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="panel p-5 w-full" style={{ maxWidth: width }} role="dialog" aria-modal="true" aria-label={title}>
        <div className="flex items-center justify-between mb-4">
          <h2 className="h2">{title}</h2>
          <button className="btn btn-ghost btn-sm" onClick={onClose} aria-label="Close"><X size={16} /></button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function FormModal({ title, fields, initial, onSave, onClose, saveLabel = "Save", onDelete, deleteLabel = "Delete" }) {
  const [v, setV] = useState(initial);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (k, val) => setV((p) => ({ ...p, [k]: val }));
  const submit = async () => {
    const miss = fields.find((f) => f.required && !String(v[f.key] ?? "").trim());
    if (miss) return setErr(`Fill in "${miss.label}" to save.`);
    for (const f of fields) {
      const m = f.validate && f.validate(v[f.key], v);
      if (m) return setErr(m);
    }
    setBusy(true);
    await onSave(v);
    setBusy(false);
  };
  return (
    <Modal title={title} onClose={onClose}>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {fields.filter((f) => !f.when || f.when(v)).map((f) => (
          <label key={f.key} className={f.wide ? "sm:col-span-2" : ""}>
            <span className="lbl">{f.label}</span>
            {f.hint && <span className="muted" style={{ display: "block", fontSize: "0.75rem", margin: "-2px 0 4px" }}>{f.hint}</span>}
            {f.type === "checkbox" ? (
              <span className="flex items-center gap-2" style={{ minHeight: "2.2rem" }}>
                <input type="checkbox" checked={!!v[f.key]} onChange={(e) => set(f.key, e.target.checked)} /> {f.checkLabel || "Yes"}
              </span>
            ) : f.type === "datalist" ? (
              <>
                <input className="inp" list={`dl-${f.key}`} value={v[f.key] ?? ""} onChange={(e) => set(f.key, e.target.value)} placeholder={f.placeholder} />
                <datalist id={`dl-${f.key}`}>{(f.options || []).map((o) => <option key={o} value={o} />)}</datalist>
              </>
            ) : f.type === "select" ? (
              <select className="inp" value={v[f.key] ?? ""} onChange={(e) => set(f.key, e.target.value)}>
                {f.options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
            ) : f.type === "textarea" ? (
              <textarea className="inp" rows={3} value={v[f.key] ?? ""} onChange={(e) => set(f.key, e.target.value)} />
            ) : (
              <input className="inp" type={f.type || "text"} inputMode={f.inputMode} value={v[f.key] ?? ""} placeholder={f.placeholder}
                onChange={(e) => set(f.key, e.target.value)} />
            )}
          </label>
        ))}
      </div>
      {err && <p className="err" style={{ margin: "12px 0 0" }}>{err}</p>}
      <div className="flex justify-end gap-2 mt-5">
        {onDelete && <button className="btn btn-danger" style={{ marginRight: "auto" }} onClick={() => { onDelete(); onClose(); }}>{deleteLabel}</button>}
        <button className="btn" onClick={onClose}>Cancel</button>
        <button className="btn btn-primary" disabled={busy} onClick={submit}>{saveLabel}</button>
      </div>
    </Modal>
  );
}

export function Confirm({ title, body, action, onConfirm, onClose }) {
  return (
    <Modal title={title} onClose={onClose} width={440}>
      <p className="muted" style={{ margin: 0 }}>{body}</p>
      <div className="flex justify-end gap-2 mt-5">
        <button className="btn" onClick={onClose}>Cancel</button>
        <button className="btn" style={{ background: "var(--bad)", borderColor: "var(--bad)", color: "#fff" }}
          onClick={() => { onConfirm(); onClose(); }}>{action}</button>
      </div>
    </Modal>
  );
}

export function FileButton({ children, accept, onFile }) {
  return (
    <label className="btn file-btn">
      {children}
      <input type="file" accept={accept} onChange={(e) => { onFile(e.target.files[0]); e.target.value = ""; }} />
    </label>
  );
}

/** A small to-do list stored as an array on a record: [{ id, text, done, due? }]. */
export function Checklist({ items = [], onChange, placeholder = "Add a step", dates = false, compact = false }) {
  const [text, setText] = useState("");
  const [due, setDue] = useState("");
  const add = () => {
    const t = text.trim();
    if (!t) return;
    onChange([...items, { id: tid(), text: t, due, done: false }]);
    setText(""); setDue("");
  };
  const open = items.filter((x) => !x.done).sort((a, b) => (a.due || "9999").localeCompare(b.due || "9999"));
  const done = items.filter((x) => x.done);
  const Row = ({ t }) => (
    <li className="flex items-start gap-2" style={{ padding: compact ? "3px 0" : "5px 0", borderTop: "1px solid var(--line)" }}>
      <input type="checkbox" checked={!!t.done} style={{ marginTop: 4 }} aria-label={`${t.done ? "Reopen" : "Finish"}: ${t.text}`}
        onChange={() => onChange(items.map((x) => (x.id === t.id ? { ...x, done: !x.done, doneOn: !x.done ? todayISO() : null } : x)))} />
      <span style={{ flex: 1, fontSize: "0.875rem", textDecoration: t.done ? "line-through" : "none", color: t.done ? "var(--muted)" : undefined }}>{t.text}</span>
      {!t.done && t.due && <Pill tone={dueTone(t.due)}>{daysUntil(t.due) < 0 ? "Overdue" : "By"} {shortDate(t.due)}</Pill>}
      <button className="btn btn-ghost btn-sm" style={{ padding: "0 4px" }} aria-label={`Remove ${t.text}`} onClick={() => onChange(items.filter((x) => x.id !== t.id))}><X size={13} /></button>
    </li>
  );
  return (
    <div>
      <ul style={{ listStyle: "none", padding: 0, margin: 0 }}>
        {open.map((t) => <Row key={t.id} t={t} />)}
        {done.map((t) => <Row key={t.id} t={t} />)}
      </ul>
      <div className="flex gap-2 mt-2">
        <input className="inp" style={{ flex: 1, minWidth: 0 }} placeholder={placeholder} value={text} aria-label={placeholder}
          onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === "Enter" && add()} />
        {dates && <input className="inp" type="date" style={{ width: "9.5rem" }} value={due} onChange={(e) => setDue(e.target.value)} aria-label="Due (optional)" />}
        <button className="btn" onClick={add} disabled={!text.trim()} aria-label="Add"><Plus size={14} /></button>
      </div>
    </div>
  );
}

/** A number with a label, clickable to go somewhere. */
export function Tile({ n, label, sub, tone, onClick }) {
  return (
    <button className="panel tile" onClick={onClick}>
      <span className="tile-l">{label}</span>
      <span className="tile-n" style={tone ? { color: `var(--${tone})` } : undefined}>{n}</span>
      {sub && <span className="tile-s">{sub}</span>}
    </button>
  );
}

/** Pick a value from a short list, shown as a segmented control. */
export function Seg({ value, options, onChange, label }) {
  return (
    <div className="seg" role="group" aria-label={label}>
      {options.map((o) => {
        const v = typeof o === "string" ? o : o.value;
        return <button key={v} aria-pressed={value === v} onClick={() => onChange(v)}>{typeof o === "string" ? o : o.label}</button>;
      })}
    </div>
  );
}

export const opts = (list) => list.map((x) => ({ value: x, label: x }));
