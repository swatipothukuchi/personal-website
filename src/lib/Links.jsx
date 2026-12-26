import { useState } from "react";
import { Plus, X, Pencil, Check, ExternalLink, ChevronUp, ChevronDown, Trash2, ClipboardPaste } from "lucide-react";
import { tid } from "./util";

/** Starting groups, until you change them. */
export const LINKS_DEFAULTS = {
  groups: [
    { id: "g-everyday", name: "Everyday", links: [] },
    { id: "g-shop", name: "Shopping", links: [] },
  ],
};

const fixUrl = (u) => { const t = u.trim(); if (!t) return ""; return /^[a-z][a-z0-9+.-]*:\/\//i.test(t) ? t : `https://${t}`; };
const hostOf = (u) => { try { return new URL(u).hostname.replace(/^www\./, ""); } catch { return ""; } };
const valid = (u) => { try { const x = new URL(u); return x.protocol === "https:" || x.protocol === "http:"; } catch { return false; } };
/** A readable name from a link when you don't give one: "amazon.com". */
const guessTitle = (u) => hostOf(u) || u;

/** Pasted text → links. One per line; "Name | link", "Name link" or just the link. */
export function parseLinks(text) {
  return text.split(/\n+/).map((line) => {
    const m = line.match(/(https?:\/\/\S+|(?:[a-z0-9-]+\.)+[a-z]{2,}(?:\/\S*)?)/i);
    if (!m) return null;
    const url = fixUrl(m[1]);
    if (!valid(url)) return null;
    const title = line.replace(m[1], "").replace(/[|\-–—:]+\s*$|^\s*[|\-–—:]+/g, "").trim();
    return { id: tid(), title: title || guessTitle(url), url };
  }).filter(Boolean);
}

function Favicon({ url }) {
  const [bad, setBad] = useState(false);
  const host = hostOf(url);
  if (bad || !host) return <span className="fav fav-letter">{(host[0] || "?").toUpperCase()}</span>;
  return <img className="fav" src={`https://www.google.com/s2/favicons?domain=${host}&sz=32`} alt="" width="16" height="16" loading="lazy" onError={() => setBad(true)} />;
}

/** Your bookmarks, in groups you name. */
export default function Links({ links, saveLinks, notify }) {
  const groups = links.groups || [];
  const [editing, setEditing] = useState(false);
  const [newGroup, setNewGroup] = useState("");
  const save = (g, msg) => saveLinks({ groups: g }, msg);
  const setGroup = (id, patch) => save(groups.map((g) => (g.id === id ? { ...g, ...patch } : g)));
  const move = (i, d) => { const g = [...groups]; const j = i + d; if (j < 0 || j >= g.length) return; [g[i], g[j]] = [g[j], g[i]]; save(g); };
  const addGroup = () => { const n = newGroup.trim(); if (!n) return; save([...groups, { id: tid(), name: n, links: [] }]); setNewGroup(""); };
  const openAll = (g) => {
    let blocked = 0;
    g.links.forEach((l) => { if (!window.open(l.url, "_blank", "noopener")) blocked++; });
    if (blocked) notify(`Your browser blocked ${blocked} of the tabs. Allow pop-ups for this site to open a whole group at once.`, "bad");
  };

  return (
    <section className="panel p-4">
      <div className="flex items-center justify-between gap-2 mb-2">
        <h2 className="h2">Links</h2>
        <button className="btn btn-sm" onClick={() => setEditing(!editing)} aria-pressed={editing}>{editing ? <><Check size={13} /> Done</> : <><Pencil size={13} /> Edit</>}</button>
      </div>
      <div className="link-groups">
        {groups.map((g, i) => (
          <LinkGroup key={g.id} g={g} editing={editing} notify={notify} onChange={(patch) => setGroup(g.id, patch)} onOpenAll={() => openAll(g)}
            onUp={i > 0 ? () => move(i, -1) : null} onDown={i < groups.length - 1 ? () => move(i, 1) : null}
            onDelete={() => { if (!g.links.length || window.confirm(`Delete the group "${g.name}" and its ${g.links.length} links?`)) save(groups.filter((x) => x.id !== g.id), `Deleted ${g.name}.`); }} />
        ))}
      </div>
      {editing && (
        <form className="flex gap-2 mt-3" onSubmit={(e) => { e.preventDefault(); addGroup(); }}>
          <input className="inp" placeholder="New group (e.g. Gift ideas)" value={newGroup} onChange={(e) => setNewGroup(e.target.value)} aria-label="New group name" />
          <button className="btn" disabled={!newGroup.trim()}><Plus size={14} /> Group</button>
        </form>
      )}
    </section>
  );
}

function LinkGroup({ g, editing, notify, onChange, onOpenAll, onUp, onDown, onDelete }) {
  const [adding, setAdding] = useState(false);
  const [title, setTitle] = useState("");
  const [url, setUrl] = useState("");
  const [paste, setPaste] = useState(null); // text while pasting many
  const add = () => {
    const u = fixUrl(url);
    if (!valid(u)) return notify("That doesn't look like a link.", "bad");
    onChange({ links: [...g.links, { id: tid(), title: title.trim() || guessTitle(u), url: u }] });
    setTitle(""); setUrl("");
  };
  const addMany = () => {
    const found = parseLinks(paste || "");
    if (!found.length) return notify("No links found in that text.", "bad");
    onChange({ links: [...g.links, ...found] }); setPaste(null);
    notify(`Added ${found.length} link${found.length > 1 ? "s" : ""} to ${g.name}.`);
  };
  const setLink = (id, patch) => onChange({ links: g.links.map((l) => (l.id === id ? { ...l, ...patch } : l)) });
  const moveLink = (i, d) => { const l = [...g.links]; const j = i + d; if (j < 0 || j >= l.length) return; [l[i], l[j]] = [l[j], l[i]]; onChange({ links: l }); };

  return (
    <div className="link-group">
      <div className="flex items-center gap-1">
        {editing
          ? <input className="inp inp-sm" style={{ flex: 1, fontWeight: 600 }} defaultValue={g.name} aria-label="Group name" onBlur={(e) => e.target.value.trim() && e.target.value.trim() !== g.name && onChange({ name: e.target.value.trim() })} />
          : <strong style={{ flex: 1, fontSize: "0.875rem" }}>{g.name}</strong>}
        {!editing && g.links.length > 1 && <button className="btn btn-ghost btn-sm" onClick={onOpenAll} title={`Open all ${g.links.length} in new tabs`}><ExternalLink size={13} /> All</button>}
        {editing && <>
          <button className="btn btn-ghost btn-sm icon-only" disabled={!onUp} onClick={onUp} aria-label={`Move ${g.name} up`}><ChevronUp size={14} /></button>
          <button className="btn btn-ghost btn-sm icon-only" disabled={!onDown} onClick={onDown} aria-label={`Move ${g.name} down`}><ChevronDown size={14} /></button>
          <button className="btn btn-ghost btn-sm icon-only" onClick={onDelete} aria-label={`Delete ${g.name}`}><Trash2 size={14} /></button>
        </>}
      </div>
      <ul className="link-list">
        {g.links.map((l, i) => (
          <li key={l.id}>
            {editing ? (
              <div className="link-edit">
                <input className="inp inp-sm" defaultValue={l.title} aria-label="Name" onBlur={(e) => e.target.value.trim() !== l.title && setLink(l.id, { title: e.target.value.trim() || guessTitle(l.url) })} />
                <input className="inp inp-sm" defaultValue={l.url} aria-label="Link" onBlur={(e) => { const u = fixUrl(e.target.value); if (u !== l.url) { if (valid(u)) setLink(l.id, { url: u }); else { notify("That doesn't look like a link.", "bad"); e.target.value = l.url; } } }} />
                <span className="flex">
                  <button className="btn btn-ghost btn-sm icon-only" disabled={i === 0} onClick={() => moveLink(i, -1)} aria-label={`Move ${l.title} up`}><ChevronUp size={13} /></button>
                  <button className="btn btn-ghost btn-sm icon-only" disabled={i === g.links.length - 1} onClick={() => moveLink(i, 1)} aria-label={`Move ${l.title} down`}><ChevronDown size={13} /></button>
                  <button className="btn btn-ghost btn-sm icon-only" onClick={() => onChange({ links: g.links.filter((x) => x.id !== l.id) })} aria-label={`Remove ${l.title}`}><X size={13} /></button>
                </span>
              </div>
            ) : (
              <a className="link-row" href={l.url} target="_blank" rel="noreferrer" title={l.url}><Favicon url={l.url} /><span>{l.title}</span></a>
            )}
          </li>
        ))}
        {!g.links.length && !adding && <li className="muted" style={{ fontSize: "0.8125rem", padding: "4px 2px" }}>No links yet.</li>}
      </ul>
      {paste !== null ? (
        <div className="grid gap-1 mt-1">
          <textarea className="inp" rows={4} autoFocus value={paste} onChange={(e) => setPaste(e.target.value)} placeholder={"Paste links, one per line.\nYou can put a name first: Rain jacket | https://…"} aria-label="Paste links" />
          <div className="flex gap-1"><button className="btn btn-primary btn-sm" onClick={addMany}>Add links</button><button className="btn btn-ghost btn-sm" onClick={() => setPaste(null)}>Cancel</button></div>
        </div>
      ) : adding ? (
        <form className="grid gap-1 mt-1" onSubmit={(e) => { e.preventDefault(); add(); }}>
          <input className="inp inp-sm" autoFocus placeholder="Link" value={url} onChange={(e) => setUrl(e.target.value)} aria-label="Link" />
          <div className="flex gap-1">
            <input className="inp inp-sm" placeholder="Name (optional)" value={title} onChange={(e) => setTitle(e.target.value)} aria-label="Name" />
            <button className="btn btn-sm" disabled={!url.trim()} aria-label="Add link"><Plus size={13} /></button>
            <button type="button" className="btn btn-ghost btn-sm icon-only" onClick={() => { setAdding(false); setUrl(""); setTitle(""); }} aria-label="Stop adding"><X size={13} /></button>
          </div>
        </form>
      ) : (
        <div className="flex gap-1 mt-1">
          <button className="btn btn-ghost btn-sm" onClick={() => setAdding(true)}><Plus size={13} /> Add</button>
          <button className="btn btn-ghost btn-sm" onClick={() => setPaste("")} title="Paste a bunch of links at once, like a tab group"><ClipboardPaste size={13} /> Paste many</button>
        </div>
      )}
    </div>
  );
}
