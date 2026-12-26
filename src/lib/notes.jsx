import { useEffect, useRef, useState } from "react";
import {
  PanelRight, Maximize2, Trash2, Pin, PinOff, Plus, X, FileDown, Copy, ChevronLeft, Palette, Music, Sun, Moon, Lock, LockOpen, Volume2, VolumeX,
} from "lucide-react";
import { useTypingSound } from "./typeSound";
import NoteEditor from "./NoteEditor";
import { toText, fileBase } from "./doc/docHtml";
import { Confirm } from "./ui";
import { LockedNote, VaultPrompt } from "./vault";
import { useSpotify, SpotifyDeck, DeckPill } from "./spotifyPlayer";
import { shortDate, todayISO } from "./util";
import { SITE_NAME } from "../firebase";

/* ---------- colors ---------- */

/** "theme" follows the look you picked; the rest stay the same in every look. */
const SEASON_NOTE_NAMES = {
  pond: ['Duckling', 'Peach', 'Rose', 'Sage', 'Pond', 'Heather', 'Paper'],
  summer: ['Sunflower', 'Coral', 'Watermelon', 'Lime', 'Pool', 'Ocean', 'Sand'],
  spring: ['Lemon', 'Blossom', 'Cherry', 'New leaf', 'Mint', 'Lilac', 'Petal'],
  fall: ['Mustard', 'Pumpkin', 'Rust', 'Cranberry', 'Olive', 'Cinnamon', 'Parchment'],
  winter: ['Frost', 'Ice', 'Pine', 'Holly', 'Silver', 'Twilight', 'Snow'],
};
// Saved notes keep their slot; what the slot looks like (and is called) follows the season's theme.
const SLOTS = ["butter", "peach", "blush", "mint", "sky", "lilac", "paper"];
const seasonNow = () => (typeof document !== "undefined" && SEASON_NOTE_NAMES[document.documentElement.dataset.theme] ? document.documentElement.dataset.theme : "pond");
export const noteColors = () => [{ id: "theme", name: "Match my theme" }, ...SLOTS.map((id, i) => ({ id, name: SEASON_NOTE_NAMES[seasonNow()][i] }))];
export const NOTE_COLORS = noteColors();
export const noteColor = (id) => (SLOTS.includes(id) ? `var(--sn-${id})` : "var(--sn-theme)");
export const untitled = (t) => (t || "").trim() || "Untitled note";
export const ON_DAY_MAX = 6; // stickies that fit on My day; the rest wait in Notes

export function ColorPicker({ value, onPick, label = "Note color" }) {
  const [open, setOpen] = useState(false);
  const box = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const off = (e) => { if (!box.current?.contains(e.target)) setOpen(false); };
    document.addEventListener("mousedown", off);
    return () => document.removeEventListener("mousedown", off);
  }, [open]);
  return (
    <span className="color-pick" ref={box}>
      <button type="button" className="tb" aria-label={label} title={label} aria-expanded={open} onClick={() => setOpen(!open)}><Palette size={14} /></button>
      {open && (
        <span className="color-pop" role="listbox" aria-label={label}>
          {noteColors().map((c) => (
            <button key={c.id} type="button" role="option" aria-selected={(value || "theme") === c.id} title={c.name} aria-label={c.name}
              className={`swatch ${c.id === "theme" ? "swatch-theme" : ""}`} style={{ background: noteColor(c.id) }}
              onClick={() => { onPick(c.id); setOpen(false); }} />
          ))}
        </span>
      )}
    </span>
  );
}

/* ---------- a sticky note ---------- */

export function Sticky({ note, api, notes: nt, autoFocus, tilt = 0 }) {
  const [confirm, setConfirm] = useState(false);
  const [title, setTitle] = useState(note.title || "");
  useEffect(() => setTitle(note.title || ""), [note.title]);
  return (
    <article className="sticky" style={{ "--note": noteColor(note.color), "--tilt": `${tilt}deg` }}>
      <div className="sticky-head">
        <input className="sticky-title" value={title} placeholder="Title" aria-label="Note title"
          onChange={(e) => setTitle(e.target.value)} onBlur={() => title !== (note.title || "") && api.update(note.id, { title: title.trim(), updatedAt: Date.now() })}
          onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()} />
        <div className="sticky-acts">
          <ColorPicker value={note.color} onPick={(c) => api.update(note.id, { color: c })} />
          <button type="button" className="tb" title="Open on the side" aria-label="Open on the side" onClick={() => nt.openSide(note.id)}><PanelRight size={14} /></button>
          <button type="button" className="tb" title="Open in Notes" aria-label="Open in Notes" onClick={() => nt.openFull(note.id)}><Maximize2 size={14} /></button>
          <button type="button" className="tb" title="Take off My day (stays in Notes)" aria-label="Take off My day" onClick={() => api.update(note.id, { onDay: false }, "Moved to Notes.")}><PinOff size={14} /></button>
          <button type="button" className="tb" title="Delete" aria-label="Delete note" onClick={() => setConfirm(true)}><Trash2 size={14} /></button>
        </div>
      </div>
      <NoteEditor note={note} api={api} variant="sticky" autoFocus={autoFocus} placeholder="Jot it down…" />
      {confirm && <Confirm title={`Delete "${untitled(note.title)}"?`} body="The note will be gone for good." action="Delete" onConfirm={() => api.remove(note.id)} onClose={() => setConfirm(false)} />}
    </article>
  );
}

const TILTS = [-1.2, 0.9, -0.6, 1.3, -1, 0.5];

/** The stickies on My day, with a button to add one. More than fit go to the Notes tab. */
export function StickyBoard({ s, nt }) {
  const [all, api] = s.notes;
  const [fresh, setFresh] = useState(null);
  const onDay = all.filter((n) => n.onDay).sort(byOrder);
  const shown = onDay.slice(0, ON_DAY_MAX);
  const extra = onDay.length - shown.length;
  const add = async () => {
    const id = await api.add({ title: "", html: "", text: "", color: lastColor(all), onDay: true, order: Date.now(), updatedAt: Date.now() });
    if (id) setFresh(id);
  };
  return (
    <section>
      <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
        <h2 className="h2">Sticky notes</h2>
        <div className="flex gap-2">
          {(extra > 0 || all.length > shown.length) && <button className="btn btn-sm btn-ghost" onClick={() => nt.go()}>{extra > 0 ? `${extra} more in Notes` : "All notes"}</button>}
          <button className="btn btn-sm" onClick={add}><Plus size={14} /> New sticky</button>
        </div>
      </div>
      {shown.length === 0 ? (
        <button className="sticky sticky-empty" onClick={add} style={{ "--note": noteColor(lastColor(all)) }}><Plus size={16} /> Stick a note here</button>
      ) : (
        <div className="sticky-board">
          {shown.map((n, i) => <Sticky key={n.id} note={n} api={api} notes={nt} autoFocus={n.id === fresh} tilt={TILTS[i % TILTS.length]} />)}
        </div>
      )}
    </section>
  );
}
const byOrder = (a, b) => (a.order || a.createdAt || 0) - (b.order || b.createdAt || 0);
const lastColor = (all) => [...all].sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))[0]?.color || "theme";

/* ---------- a note opened up (Notes tab or the side panel) ---------- */

export function NoteFull({ note, api, nt, side, session, onBack }) {
  const [status, setStatus] = useState("");
  const [title, setTitle] = useState(note.title || "");
  const [confirm, setConfirm] = useState(false);
  const [askPass, setAskPass] = useState(false);
  const [unprivate, setUnprivate] = useState(false);
  const [clack, setClack] = useTypingSound();
  const saveRef = useRef(null);
  useEffect(() => setTitle(note.title || ""), [note.id, note.title]);
  const vault = nt.vault;
  const saveTitle = () => title !== (note.title || "") && api.update(note.id, { title: title.trim(), updatedAt: Date.now() });
  const flush = async () => { await saveTitle(); await saveRef.current?.(); };
  const exportAs = async (kind) => {
    await flush();
    const html = note.html || "";
    const d = { title: untitled(title), html: document.querySelector(`[data-note="${note.id}"] .note-body`)?.innerHTML || html, by: SITE_NAME || "", date: shortDate(todayISO()) };
    const { sanitize } = await import("./doc/docHtml");
    d.html = sanitize(d.html);
    if (kind === "pdf") (await import("./doc/docPdf")).downloadDocPdf(d);
    if (kind === "docx") (await import("./doc/docx")).downloadDocx(d);
    if (kind === "text") {
      try { await navigator.clipboard.writeText(`${d.title}\n\n${toText(d.html)}`); nt.notify?.("Copied the text."); }
      catch { nt.notify?.("Couldn't copy. Select the text and copy it instead.", "bad"); }
    }
  };
  if (note.locked) return (
    <div className={`note-full ${side ? "is-side" : ""} ${session ? "is-session" : ""}`} data-note={note.id}>
      <div className="doc-bar">
        {side ? <button className="btn btn-ghost btn-sm" onClick={() => nt.closeSide()} aria-label="Close the side panel" title="Close"><X size={15} /></button>
          : <button className="btn btn-ghost btn-sm" onClick={onBack}><ChevronLeft size={15} /> All notes</button>}
      </div>
      <div className="doc-paper note-paper" style={{ "--note": noteColor(note.color) }}><LockedNote vault={vault} note={note} /></div>
    </div>
  );
  const goPrivate = () => (vault?.status === "open" ? flush().then(() => vault.makePrivate({ ...note, title: title.trim() })) : setAskPass(true));
  return (
    <div className={`note-full ${side ? "is-side" : ""} ${session ? "is-session" : ""}`} data-note={note.id}>
      <div className="doc-bar">
        {side ? <>
          <button className="btn btn-ghost btn-sm" onClick={async () => { await flush(); nt.openFull(note.id); }} title="Open it in the Notes tab"><Maximize2 size={14} /> Full page</button>
          <button className="btn btn-ghost btn-sm" onClick={async () => { await flush(); nt.closeSide(); }} aria-label="Close the side panel" title="Close"><X size={15} /></button>
        </> : <>
          <button className="btn btn-ghost btn-sm" onClick={async () => { await flush(); onBack(); }}><ChevronLeft size={15} /> All notes</button>
          <button className="btn btn-ghost btn-sm hidden lg:inline-flex" onClick={async () => { await flush(); nt.openSide(note.id); onBack(); }} title="Keep it open on the right while you use the rest of the site"><PanelRight size={14} /> Open on the side</button>
        </>}
        <span className="muted doc-status" role="status">{status}</span>
        <div className="flex flex-wrap items-center gap-1">
          {session && nt.setDark && (
            <button className="btn btn-ghost btn-sm" onClick={() => nt.setDark(!nt.dark)} title={nt.dark ? "Light paper and page" : "Dark paper and page"}
              aria-label={nt.dark ? "Light mode" : "Dark mode"}>{nt.dark ? <Sun size={14} /> : <Moon size={14} />} {nt.dark ? "Light" : "Dark"}</button>
          )}
          <button className="btn btn-ghost btn-sm" onClick={() => setClack(!clack)} aria-pressed={clack}
            aria-label={clack ? "Turn off typing sounds" : "Turn on typing sounds"} title={clack ? "Typing sounds on" : "Typing sounds off"}>{clack ? <Volume2 size={14} /> : <VolumeX size={14} />}</button>
          <ColorPicker value={note.color} onPick={(c) => api.update(note.id, { color: c })} />
          {vault && (note.private ? <>
            <button className="btn btn-sm" onClick={async () => { await flush(); vault.lock(); }} title="Lock your private notes now"><Lock size={14} /> Lock</button>
            <button className="btn btn-ghost btn-sm" onClick={() => setUnprivate(true)} aria-label="Stop keeping this note private" title="Stop keeping it private"><LockOpen size={14} /></button>
          </> : <button className="btn btn-ghost btn-sm" onClick={goPrivate} title="Scramble it with your passphrase so only you can read it"><Lock size={14} /> Make private</button>)}
          {!note.private && <button className="btn btn-sm" onClick={() => api.update(note.id, note.onDay ? { onDay: false } : { onDay: true, order: Date.now() }, note.onDay ? "Taken off My day." : "Stuck on My day.")}
            title={note.onDay ? "Take it off My day" : "Show it as a sticky on My day"}>{note.onDay ? <><PinOff size={14} /> On My day</> : <><Pin size={14} /> Stick on My day</>}</button>}
          <button className="btn btn-sm" onClick={() => exportAs("pdf")}><FileDown size={14} /> PDF</button>
          <button className="btn btn-sm" onClick={() => exportAs("docx")}><FileDown size={14} /> Word</button>
          <button className="btn btn-ghost btn-sm" onClick={() => exportAs("text")} aria-label="Copy the text" title="Copy the text"><Copy size={14} /></button>
          <button className="btn btn-ghost btn-sm btn-danger" onClick={() => setConfirm(true)} aria-label="Delete this note" title="Delete"><Trash2 size={14} /></button>
        </div>
      </div>
      <div className="doc-paper note-paper" style={{ "--note": noteColor(note.color) }}>
        <input className="doc-title" value={title} placeholder="Untitled note" aria-label="Note title"
          onChange={(e) => setTitle(e.target.value)} onBlur={saveTitle}
          onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); e.currentTarget.closest(".note-full")?.querySelector(".note-body")?.focus(); } }} />
        <NoteEditor key={note.id} note={note} api={api} variant="full" onStatus={setStatus} saveRef={saveRef} />
      </div>
      {confirm && <Confirm title={`Delete "${untitled(note.title)}"?`} body="The note will be gone for good." action="Delete"
        onConfirm={async () => { await api.remove(note.id, "Note deleted."); side ? nt.closeSide() : onBack(); }} onClose={() => setConfirm(false)} />}
      {askPass && <VaultPrompt vault={vault} onClose={() => setAskPass(false)} onDone={() => flush().then(() => vault.makePrivate({ ...note, title: title.trim() }))} />}
      {unprivate && <Confirm title="Stop keeping this note private?" body="It'll be saved as a normal note again, readable by anyone who can get into your account." action="Make it normal"
        onConfirm={async () => { await flush(); vault.makePublic(note); }} onClose={() => setUnprivate(false)} />}
    </div>
  );
}

/** The panel on the right that keeps a note open while you use the rest of the site. */
export function SideNote({ s, nt, id }) {
  const [all, api, loaded] = s.notes;
  const note = all.find((n) => n.id === id);
  if (!note) return loaded ? <div className="p-4"><p style={{ marginTop: 0 }}>This note isn't here any more.</p><button className="btn btn-sm" onClick={nt.closeSide}><X size={14} /> Close</button></div> : <p className="muted p-4">Loading…</p>;
  return <NoteFull note={note} api={api} nt={nt} side />;
}

/* ---------- music ---------- */

/** Any Spotify link (playlist, album, track, artist, show, episode) as the address of its player. */
export function spotifyEmbed(url) {
  const s = String(url || "").trim();
  let m = s.match(/^spotify:(playlist|album|track|artist|show|episode):([A-Za-z0-9]+)/);
  if (!m) m = s.match(/open\.spotify\.com\/(?:intl-[a-z-]+\/)?(?:embed\/)?(playlist|album|track|artist|show|episode)\/([A-Za-z0-9]+)/);
  return m ? `https://open.spotify.com/embed/${m[1]}/${m[2]}?utm_source=generator&theme=0` : "";
}

/* ---------- the music player: sits in a spot on the page (a "dock"), keeps playing when you leave ---------- */

// Only one player, so the song doesn't restart: it's drawn over whichever dock is on the page right now.
let dockEl = null;
const dockSubs = new Set();
const setDockEl = (el) => { dockEl = el; dockSubs.forEach((f) => f()); };

/** Where the player shows: the Notes tab's side column, or beside the page in a writing session. */
export function MusicDock({ height = 380 }) {
  const ref = useRef(null);
  const spot = useSpotify();
  useEffect(() => {
    const el = ref.current;
    setDockEl(el);
    return () => { if (dockEl === el) setDockEl(null); };
  }, []);
  // the site's own Spotify player: drawn right here, the sound doesn't depend on it
  if (spot.status === "ready" || spot.status === "loading") return <div ref={ref} className="music-dock is-deck"><SpotifyDeck /></div>;
  return <div ref={ref} className="music-dock" style={{ height }} />;
}

/**
 * The Spotify player. On a dock it shows big (cover, songs); anywhere else it keeps playing out of sight,
 * with a small "now playing" bar to get back to it or stop it.
 */
export function MusicPlayer({ space, open, setOpen, goNotes }) {
  const spot = useSpotify();
  const sync = spot.status === "ready" || spot.status === "loading";
  const src = sync ? "" : spotifyEmbed(space.spotify);
  const [dock, setDock] = useState(dockEl);
  const box = useRef(null);
  useEffect(() => { const f = () => setDock(dockEl); dockSubs.add(f); f(); return () => dockSubs.delete(f); }, []);
  useEffect(() => {
    if (!dock || !open || !src) return undefined;
    let raf;
    const tick = () => {
      const r = dock.getBoundingClientRect(), b = box.current;
      if (b) { b.style.top = `${r.top}px`; b.style.left = `${r.left}px`; b.style.width = `${r.width}px`; b.style.height = `${r.height}px`; }
      raf = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(raf);
  }, [dock, open, src]);
  if (sync) return dock ? null : <DeckPill goNotes={goNotes} />;
  if (!open || !src) return null;
  return (
    <>
      <div ref={box} className={`music-frame ${dock ? "is-docked" : "is-away"} no-print`}>
        <iframe key={src} title="Spotify player" src={src} width="100%" height="100%" frameBorder="0"
          allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture" style={{ display: "block", borderRadius: 14 }} />
      </div>
      {!dock && (
        <div className="music-pill no-print" role="region" aria-label="Now playing">
          <Music size={14} style={{ color: "var(--accent)", flex: "none" }} />
          <button className="linkish" onClick={goNotes} title="Show the player in Notes">{space.spotifyName || "Playing"}</button>
          <button type="button" className="tb" title="Stop the music" aria-label="Stop the music" onClick={() => setOpen(false)}><X size={14} /></button>
        </div>
      )}
    </>
  );
}

/* ---------- upkeep ---------- */

const started = new Set();
/** Your old "On my mind" thoughts become one sticky the first time, so nothing is lost. */
export function useNotesUpkeep(s) {
  const [thoughts, , tReady] = s.thoughts;
  const [notes, api, nReady] = s.notes;
  const [space, saveSpace, spReady] = s.space;
  const ready = tReady && nReady && spReady;
  useEffect(() => {
    if (!ready || space.thoughtsMoved || started.has("thoughts")) return;
    started.add("thoughts");
    if (thoughts.length && !notes.some((n) => n.id === "on-my-mind")) {
      const items = [...thoughts].sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0)).map((t) => `<li>${esc(t.text)}</li>`).join("");
      const html = `<ul>${items}</ul>`;
      api.set("on-my-mind", { title: "On my mind", html, text: toText(html).slice(0, 400), color: "theme", onDay: true, order: 1, updatedAt: Date.now() });
    }
    saveSpace({ thoughtsMoved: true });
  }, [ready]); // eslint-disable-line react-hooks/exhaustive-deps
}
const esc = (t) => String(t || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
export { fileBase };
