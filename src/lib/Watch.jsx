import { useEffect, useRef, useState } from "react";
import { Tv, X, Plus, PanelRight, PanelLeft } from "lucide-react";
import { tid } from "./util";

const NETFLIX = "https://www.netflix.com/browse";
const isNetflix = (u) => { try { return /(^|\.)netflix\.com$/i.test(new URL(u).hostname); } catch { return false; } };

/**
 * Opens a page in its own window filling half the screen. Netflix won't play inside another site,
 * so this is the way to watch next to it. Reuses the same window each time.
 */
export function openSide(url, side = "right") {
  const sw = window.screen.availWidth, sh = window.screen.availHeight;
  const sl = window.screen.availLeft ?? 0, st = window.screen.availTop ?? 0;
  const w = Math.floor(sw / 2);
  const left = side === "right" ? sl + sw - w : sl;
  const win = window.open(url, "home-watch", `popup=yes,width=${w},height=${sh},left=${left},top=${st}`);
  if (!win) return false;
  try { win.moveTo(left, st); win.resizeTo(w, sh); } catch { /* the browser decides */ }
  win.focus?.();
  return true;
}

/** The TV button in the top bar: Netflix, or one of your shows, in half the screen. */
export default function WatchMenu({ watch, saveWatch, notify, className = "btn btn-ghost", size = 16 }) {
  const [open, setOpen] = useState(false);
  const [side, setSideState] = useState(() => localStorage.getItem("home:watchSide") || "right");
  const setSide = (v) => { setSideState(v); localStorage.setItem("home:watchSide", v); };
  const [title, setTitle] = useState("");
  const [url, setUrl] = useState("");
  const box = useRef(null);
  const shows = watch.shows || [];
  useEffect(() => {
    if (!open) return;
    const down = (e) => { if (box.current && !box.current.contains(e.target)) setOpen(false); };
    const key = (e) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", down); document.addEventListener("keydown", key);
    return () => { document.removeEventListener("mousedown", down); document.removeEventListener("keydown", key); };
  }, [open]);

  const go = (u, name) => {
    if (!openSide(u, side)) return notify("Your browser blocked the new window. Allow pop-ups for this site and try again.", "bad");
    if (name) saveWatch({ shows: shows.map((x) => (x.url === u ? { ...x, last: Date.now() } : x)) });
    setOpen(false);
  };
  const add = () => {
    const u = url.trim();
    if (!isNetflix(u)) return notify("Paste a link from netflix.com (open the show on Netflix and copy the address).", "bad");
    saveWatch({ shows: [...shows, { id: tid(), title: title.trim() || "Show", url: u, last: Date.now() }] }, "Saved to your shows.");
    setTitle(""); setUrl("");
  };
  const sorted = [...shows].sort((a, b) => (b.last || 0) - (a.last || 0));

  return (
    <div ref={box} style={{ position: "relative" }}>
      <button className={className} aria-expanded={open} aria-label="Watch Netflix side by side" title="Watch Netflix side by side" onClick={() => setOpen(!open)}><Tv size={size} /></button>
      {open && (
        <div className="watch-pop" role="dialog" aria-label="Watch side by side">
          <div className="flex items-center justify-between gap-2">
            <strong>Watch side by side</strong>
            <div className="seg" role="group" aria-label="Which half">
              <button aria-pressed={side === "left"} onClick={() => setSide("left")} title="Left half"><PanelLeft size={14} /></button>
              <button aria-pressed={side === "right"} onClick={() => setSide("right")} title="Right half"><PanelRight size={14} /></button>
            </div>
          </div>
          <button className="btn btn-primary" onClick={() => go(NETFLIX)}><Tv size={15} /> Open Netflix on the {side} half</button>
          {sorted.length > 0 && (
            <ul className="watch-list">
              {sorted.map((x) => (
                <li key={x.id} className="flex items-center gap-1">
                  <button className="btn btn-ghost btn-sm" style={{ flex: 1, justifyContent: "flex-start", minWidth: 0 }} onClick={() => go(x.url, x.title)} title={x.url}>
                    <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{x.title}</span>
                  </button>
                  <button className="btn btn-ghost btn-sm" style={{ padding: "0 4px" }} aria-label={`Remove ${x.title}`} onClick={() => saveWatch({ shows: shows.filter((y) => y.id !== x.id) })}><X size={13} /></button>
                </li>
              ))}
            </ul>
          )}
          <div className="grid gap-1">
            <span className="lbl">Save a show</span>
            <input className="inp" placeholder="Name (e.g. The Bear)" value={title} onChange={(e) => setTitle(e.target.value)} />
            <div className="flex gap-1">
              <input className="inp" placeholder="Netflix link" value={url} onChange={(e) => setUrl(e.target.value)} onKeyDown={(e) => e.key === "Enter" && add()} />
              <button className="btn btn-sm" onClick={add} aria-label="Save show"><Plus size={14} /></button>
            </div>
          </div>
          <p className="muted" style={{ margin: 0, fontSize: "0.75rem" }}>
            Netflix opens in its own window on half your screen. To put this site on the other half: Windows key + {side === "right" ? "←" : "→"}, or on a Mac, hold the green button and tile it {side === "right" ? "left" : "right"}.
          </p>
        </div>
      )}
    </div>
  );
}
