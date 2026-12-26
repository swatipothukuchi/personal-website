import { useState } from "react";
import { THEMES, SEASONS, seasonNow, themeIdOf, themeOf, MODES, modeOf } from "../lib/themes";
import { Download, Upload } from "lucide-react";
import { PageHead, FileButton, Confirm } from "../lib/ui";
import { COLLECTIONS, METAS, useImporter } from "../lib/store";
import { CLOUD, LAB_LINKED, LAB_URL } from "../firebase";
import { todayISO } from "../lib/util";
import { APP_ICONS, iconOf } from "../lib/appIcon";
import { GoogleSettings } from "../lib/GoogleCal";

/** Shrink a picture so it fits comfortably in your saved data. */
function shrink(file, maxW, square) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const side = Math.min(img.width, img.height);
      const sw = square ? side : img.width, sh = square ? side : img.height;
      const scale = Math.min(1, maxW / sw);
      const c = document.createElement("canvas");
      c.width = Math.round(sw * scale); c.height = Math.round(sh * scale);
      c.getContext("2d").drawImage(img, square ? (img.width - side) / 2 : 0, square ? (img.height - side) / 2 : 0, sw, sh, 0, 0, c.width, c.height);
      resolve(c.toDataURL(square && /png|gif|webp/.test(file.type) ? "image/png" : "image/jpeg", 0.82));
      URL.revokeObjectURL(img.src);
    };
    img.onerror = reject;
    img.src = URL.createObjectURL(file);
  });
}
const EMOJIS = ["🐥", "🐸", "🪷", "🌿", "🍃", "🐱", "🌼", "🍵", "🫧", "⭐", "🧺", "🪴"];

export default function SettingsPage({ rows, notify, s, gcal }) {
  const [look, saveLook] = s.look;
  const [title, setTitle] = useState(look.title || "");
  const setPic = async (file, key) => {
    if (!file) return;
    try { await saveLook({ [key]: await shrink(file, key === "cover" ? 1600 : 240, key === "icon") }, key === "cover" ? "Cover updated." : "Icon updated."); }
    catch { notify("That picture couldn't be read. Try a JPG or PNG.", "bad"); }
  };
  const importAll = useImporter();
  const [pending, setPending] = useState(null);

  const download = () => {
    const backup = { exportedAt: new Date().toISOString(), version: 1, meta: {} };
    COLLECTIONS.forEach((c) => { backup[c] = rows[c]; });
    METAS.forEach((m) => { backup.meta[m] = rows[m]; });
    const blob = new Blob([JSON.stringify(backup, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `home-backup-${todayISO()}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  };
  const pick = async (file) => {
    if (!file) return;
    try {
      const data = JSON.parse(await file.text());
      if (!COLLECTIONS.some((c) => Array.isArray(data[c]))) throw new Error("not a backup");
      setPending(data);
    } catch { notify("That file isn't a backup from this site.", "bad"); }
  };
  const counts = COLLECTIONS.map((c) => [c, rows[c].length]).filter(([, n]) => n);

  return (
    <>
      <PageHead title="Settings and look" />
      <section className="panel p-4 mb-4">
        <h2 className="h2">Theme</h2>
        <p className="muted" style={{ margin: "2px 0 0", fontSize: "0.875rem" }}>Colors and pictures for the whole site. It follows you to every device{CLOUD ? "" : " once you sign in"}, in a light or a dark version.</p>
        <div className="flex items-center gap-3 mt-3 flex-wrap">
          <span style={{ fontSize: "0.875rem", fontWeight: 600 }}>Light or dark</span>
          <div className="seg" role="radiogroup" aria-label="Light or dark">
            {MODES.map((m) => (
              <button key={m.key} role="radio" aria-checked={modeOf(look) === m.key} aria-pressed={modeOf(look) === m.key} style={{ padding: "4px 12px" }}
                onClick={() => modeOf(look) !== m.key && saveLook({ mode: m.key }, m.key === "system" ? "Matching your device." : `${m.name} mode on.`)}>{m.name}</button>
            ))}
          </div>
        </div>
        <div className="theme-grid mt-3" role="radiogroup" aria-label="Theme">
          {Object.entries(THEMES).map(([id, t]) => {
            const on = themeIdOf(look) === id;
            return (
              <button key={id} type="button" role="radio" aria-checked={on} className="theme-card" onClick={() => !on && saveLook({ theme: id }, `${t.name} theme on.`)}>
                <span className="theme-pic" style={{ backgroundImage: `url(${t.art.overview})`, backgroundPosition: t.art.overviewPos }} />
                <span className="flex items-center justify-between gap-2" style={{ padding: "8px 10px 2px" }}>
                  <strong>{t.name}</strong>
                  <span className="flex gap-1" aria-hidden="true">{t.swatches.map((c) => <span key={c} className="theme-dot" style={{ background: c }} />)}</span>
                </span>
                <span className="muted" style={{ padding: "0 10px 10px", fontSize: "0.8125rem", textAlign: "left" }}>{on ? "On now · " : ""}{t.blurb}</span>
              </button>
            );
          })}
          {(() => {
            const on = themeIdOf(look) === SEASONS;
            return (
              <button type="button" role="radio" aria-checked={on} className="theme-card" onClick={() => !on && saveLook({ theme: SEASONS }, `Following the seasons: ${THEMES[seasonNow()].name} for now.`)}>
                <span className="theme-pic flex" aria-hidden="true">
                  {["spring", "summer", "fall", "winter"].map((k) => <span key={k} style={{ flex: 1, backgroundImage: `url(${THEMES[k].art.overview})`, backgroundSize: "cover", backgroundPosition: THEMES[k].art.overviewPos }} />)}
                </span>
                <span className="flex items-center justify-between gap-2" style={{ padding: "8px 10px 2px" }}>
                  <strong>Follow the seasons</strong>
                </span>
                <span className="muted" style={{ padding: "0 10px 10px", fontSize: "0.8125rem", textAlign: "left" }}>{on ? "On now · " : ""}Switches by itself: spring in March, summer in June, fall in September, winter in December. {THEMES[seasonNow()].name} right now.</span>
              </button>
            );
          })()}
        </div>
      </section>
      {APP_ICONS.length > 1 && <section className="panel p-4 mb-4">
        <h2 className="h2">App icon</h2>
        <p className="muted" style={{ margin: "2px 0 0", fontSize: "0.875rem" }}>The picture on your browser tab, and on your home screen when you add the site to it.</p>
        <div className="icon-picks mt-3" role="radiogroup" aria-label="App icon">
          {APP_ICONS.map((ic) => {
            const on = iconOf(look.appIcon).id === ic.id;
            return (
              <button key={ic.id} type="button" role="radio" aria-checked={on} className="icon-pick" onClick={() => !on && saveLook({ appIcon: ic.id }, `Icon: ${ic.name.toLowerCase()}.`)}>
                <img src={`${ic.dir}/apple-touch-icon.png${ic.v}`} alt="" />
                <span>{ic.name}</span>
                {on && <span className="muted" style={{ fontSize: "0.75rem" }}>On now</span>}
              </button>
            );
          })}
        </div>
        <p className="muted" style={{ margin: "10px 0 0", fontSize: "0.8125rem" }}>Already on your home screen? Phones keep the icon from when you added it, so remove it and add the site again to see the new one.</p>
      </section>}
      <section className="panel p-4 mb-4">
        <h2 className="h2">My day header</h2>
        <p className="muted" style={{ margin: "2px 0 0", fontSize: "0.875rem" }}>Uses the theme's picture unless you upload your own.</p>
        <div className="grid gap-4 md:grid-cols-2 mt-3">
          <div>
            <span className="lbl">Cover</span>
            <div className={`cover ${look.cover ? "has-img" : ""}`} style={{ height: "5rem", borderRadius: 12, backgroundImage: `url(${look.cover || themeOf(look).art.day})`, backgroundSize: "cover", backgroundPosition: look.cover ? "center" : themeOf(look).art.dayPos }}></div>
            <div className="flex flex-wrap gap-2 mt-2">
              <FileButton accept="image/*" onFile={(f) => setPic(f, "cover")}><Upload size={14} /> Upload a photo</FileButton>
              {look.cover && <button className="btn btn-ghost" onClick={() => saveLook({ cover: "" })}>Back to the theme's picture</button>}
            </div>
          </div>
        </div>
      </section>
      <div className="grid gap-4 lg:grid-cols-2 items-start">
        <GoogleSettings g={gcal} look={look} saveLook={saveLook} notify={notify} />
        <section className="panel p-4">
          <h2 className="h2">Where your data is saved</h2>
          {CLOUD ? (
            <p className="muted" style={{ fontSize: "0.875rem" }}>In your own Firebase project, synced across every device you sign in on. Only your account can read it (see <code>firestore.rules</code>).</p>
          ) : (
            <p className="muted" style={{ fontSize: "0.875rem" }}>
              <strong style={{ color: "var(--warn)" }}>In this browser only.</strong> Clearing site data or switching browsers or devices loses it.
              To sync, set up your own Firebase project (README, step 2), then download a backup here and restore it after signing in.
            </p>
          )}
          {LAB_LINKED && <h3 className="h3 mt-4">Lab Bench</h3>}
          {LAB_LINKED && <p className="muted" style={{ fontSize: "0.875rem", marginBottom: 0 }}>{LAB_LINKED ? <>Linked to <a href={LAB_URL} target="_blank" rel="noreferrer" style={{ color: "var(--accent)" }}>{LAB_URL.replace(/^https?:\/\//, "")}</a>. The Work tab reads from it and never writes.</> : null}</p>}
        </section>

        <section className="panel p-4">
          <h2 className="h2">Backup</h2>
          <p className="muted" style={{ fontSize: "0.875rem" }}>Everything on the site in one file. {counts.length ? counts.map(([c, n]) => `${n} ${c}`).join(", ") : "Nothing saved yet."}</p>
          <div className="flex flex-wrap gap-2">
            <button className="btn btn-primary" onClick={download}><Download size={15} /> Download a backup</button>
            <FileButton accept=".json,application/json" onFile={pick}><Upload size={15} /> Restore from a backup</FileButton>
          </div>
        </section>
      </div>
      {pending && <Confirm title="Restore this backup?" action="Restore"
        body={`Backup from ${pending.exportedAt ? new Date(pending.exportedAt).toLocaleString() : "an unknown date"}. Items in it are added ${CLOUD ? "to your synced data (items with the same id are replaced)" : "and replace what's saved in this browser"}.`}
        onConfirm={() => importAll(pending)} onClose={() => setPending(null)} />}
    </>
  );
}
