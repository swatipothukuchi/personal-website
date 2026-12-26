import { useState } from "react";
import { Plus, Pin, Search, Lock, Eye, EyeOff } from "lucide-react";
import { VaultPrompt } from "../lib/vault";
import { PageHead } from "../lib/ui";
import { NoteFull, noteColor, untitled, MusicDock, spotifyEmbed } from "../lib/notes";
import { Backdrop, MusicCorner, PicBoard, ScenePicker, seasonPics } from "../lib/StudyCorner";
import { shownThemeOf } from "../lib/themes";
import { shortDate } from "../lib/util";

const isoOf = (ms) => { const d = new Date(ms); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };

/** Every note, sticky or not, with pictures tucked in among them. Open one for a writing session. */
export default function NotesPage({ s, nt }) {
  const [all, api] = s.notes;
  const [space, saveSpace] = s.space;
  const themeId = shownThemeOf(s.look[0]);
  const [q, setQ] = useState("");
  const [ask, setAsk] = useState(null); // what to do once the passphrase is in
  const [hidePriv, setHidePriv] = useState(() => { try { return localStorage.getItem("home:hide-private") === "1"; } catch { return false; } });
  const toggleHide = () => { const v = !hidePriv; setHidePriv(v); try { localStorage.setItem("home:hide-private", v ? "1" : "0"); } catch { /* private mode */ } };
  const vault = nt.vault;
  const open = all.find((n) => n.id === nt.fullId);

  if (open) return <WritingSession note={open} api={api} nt={nt} themeId={themeId} space={space} />;

  const add = async () => {
    const id = await api.add({ title: "", html: "", text: "", color: "theme", onDay: false, order: Date.now(), updatedAt: Date.now() });
    if (id) nt.openFull(id);
  };
  const addPrivate = async () => {
    const id = await vault.addPrivate({ title: "", html: "", text: "", color: "theme", order: Date.now(), updatedAt: Date.now() });
    if (id) nt.openFull(id);
  };
  const newPrivate = () => (vault.status === "open" ? addPrivate() : setAsk(() => addPrivate));
  const needle = q.trim().toLowerCase();
  const privCount = all.filter((n) => n.private).length;
  const list = all
    .filter((n) => !(hidePriv && n.private))
    .filter((n) => !needle || (!n.locked && `${n.title || ""} ${n.text || ""}`.toLowerCase().includes(needle)))
    .sort((a, b) => (b.updatedAt || b.createdAt || 0) - (a.updatedAt || a.createdAt || 0));

  return (
    <div className="study">
      <Backdrop themeId={themeId} scene={space.scene} />
      <PageHead title="Notes">
        <ScenePicker scene={space.scene} onPick={(v) => saveSpace({ scene: v })} />
        {vault?.status === "open" && <button className="btn" onClick={vault.lock} title="Lock your private notes now"><Lock size={15} /> Lock private notes</button>}
        {vault && <button className="btn" onClick={newPrivate} title="Scrambled with your passphrase so only you can read it"><Lock size={15} /> New private note</button>}
        <button className="btn btn-primary" onClick={add}><Plus size={15} /> New note</button>
      </PageHead>
      <PicBoard themeId={themeId} only={[0, 1]} />

      <div className="notes-layout">
        <div className="min-w-0">
          <div className="flex items-center gap-2 mb-2" style={{ maxWidth: "36rem" }}>
            <Search size={15} className="muted" aria-hidden="true" />
            <input className="inp" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search your notes" aria-label="Search notes" />
            {privCount > 0 && <button className="btn btn-ghost btn-sm shrink-0" onClick={toggleHide} aria-pressed={hidePriv}
              title={hidePriv ? "Show your private notes in the list" : "Hide your private notes from the list"}>
              {hidePriv ? <><Eye size={14} /> Show private ({privCount})</> : <><EyeOff size={14} /> Hide private</>}</button>}
          </div>
          <div className="note-grid">
            {list.length === 0 && (
              <button className="sticky note-card sticky-new" onClick={add} style={{ "--note": noteColor("theme") }}><Plus size={16} /> {needle ? "Nothing matches that." : hidePriv && privCount ? "Only private notes here. They're hidden." : "Start your first note"}</button>
            )}
            {list.map((n, i) => ({ note: n, i })).map((c) => (
              <button key={c.note.id} className={`sticky note-card ${c.note.private ? "is-private" : ""}`} style={{ "--note": noteColor(c.note.color), "--tilt": `${[-0.8, 0.6, -0.4, 0.9][c.i % 4]}deg` }}
                onClick={() => (c.note.locked && !c.note.unreadable ? setAsk(() => () => nt.openFull(c.note.id)) : nt.openFull(c.note.id))}>
                <span className="note-card-title">{c.note.private && <Lock size={12} aria-label="Private" style={{ marginRight: 6, opacity: 0.7, verticalAlign: "-1px" }} />}{c.note.locked ? "Private note" : untitled(c.note.title)}{c.note.onDay && <Pin size={12} aria-label="On My day" style={{ marginLeft: 6, opacity: 0.6 }} />}</span>
                <span className="note-card-text">{c.note.private ? (c.note.locked ? "Locked" : "Private") : c.note.text || "Empty"}</span>
                <span className="note-card-date">{c.note.updatedAt ? shortDate(isoOf(c.note.updatedAt)) : ""}</span>
              </button>
            ))}
          </div>
        </div>
        <aside className="notes-aside">
          <MusicCorner space={space} saveSpace={saveSpace} nt={nt} />
          <PicBoard themeId={themeId} only={[2]} className="is-aside" />
        </aside>
      </div>
      {ask && <VaultPrompt vault={vault} onClose={() => setAsk(null)} onDone={ask} />}
    </div>
  );
}

/** A note opened up: the page in the middle of the screen, the reading room behind it, music beside it if it's on. */
function WritingSession({ note, api, nt, themeId, space }) {
  const playing = nt.music && (nt.sync || !!spotifyEmbed(space.spotify));
  const pics = seasonPics(themeId);
  // all three pictures, music or not: two on the left, one on the right with the player under it while music plays
  const pic = (src, i) => src && <figure key={src} className={`polaroid gutter-pic t${i}`}><img src={src} alt="" /></figure>;
  return (
    <div className="session" role="dialog" aria-label={`Writing: ${untitled(note.title)}`}>
      <Backdrop themeId={themeId} scene={space.scene} />
      <div className="session-gutter is-left"><div className="gutter-pics">{pic(pics[0], 0)}{pic(pics[2], 2)}</div></div>
      <div className="session-main">
        <NoteFull note={note} api={api} nt={nt} session onBack={() => nt.openFull(null)} />
      </div>
      <div className={`session-gutter is-right ${playing ? "has-music" : ""}`}>
        <div className="gutter-pics">
          {pic(pics[1], 1)}
          {playing && <div className="gutter-music"><MusicDock height="min(42vh, 22rem)" /></div>}
        </div>
      </div>
    </div>
  );
}
