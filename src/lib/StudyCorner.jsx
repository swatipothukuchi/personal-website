import { useEffect, useState } from "react";
import { Music, LogOut, Copy, Play, Check, Square } from "lucide-react";
import { THEMES } from "./themes";
import { spotifyEmbed, MusicDock } from "./notes";
import * as sp from "./spotify";
import { useSpotify, playLink, retrySync } from "./spotifyPlayer";

/* ---------- the Notes tab's study corner: a painted willow whose own leaves sway, and the season's pictures ---------- */

/** The three pictures a season brings to the study corner. */
export function seasonPics(themeId) {
  const art = THEMES[themeId]?.art || THEMES.pond.art;
  return [art.library, art.overview, art.day].filter(Boolean);
}

/** The three pictures as polaroids, scattered loosely on top of each other. */
export function PicBoard({ themeId, only, className = "" }) {
  const pics = seasonPics(themeId).map((src, i) => ({ src, i })).filter((p) => !only || only.includes(p.i));
  return (
    <div className={`pic-board ${className}`} aria-hidden="true">
      {pics.map(({ src, i }) => (
        <figure key={src} className={`polaroid board-pic b${i}`}><img src={src} alt="" loading={i ? "lazy" : "eager"} /></figure>
      ))}
    </div>
  );
}

// Each season has its own animated painting of the willow; Duck pond shares summer's.
const seasonOf = (themeId) => (themeId === "pond" || !THEMES[themeId] ? "summer" : themeId);

/** Backgrounds you can pick for the Notes tab. "willow" follows the season. */
export const SCENES = [
  { id: "willow", label: "Willow" },
  { id: "cave", label: "Cave pool", still: "/art/scenes/cave-still.jpg", moving: "/art/scenes/cave.webp" },
];

export function Backdrop({ themeId, scene = "willow" }) {
  const k = seasonOf(themeId);
  const still = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  const pick = SCENES.find((x) => x.id === scene && x.moving);
  if (pick) return (
    <div className="backdrop is-scene" aria-hidden="true">
      <div className="backdrop-still" style={{ backgroundImage: `url(${pick.still})` }} />
      <img key={pick.id} className="backdrop-scene" src={still ? pick.still : pick.moving} alt="" decoding="async" />
      <div className="backdrop-veil" />
    </div>
  );
  return (
    <div className={`backdrop is-${themeId}`} aria-hidden="true">
      <div className="backdrop-still" style={{ backgroundImage: `url(/art/${k}/willow-still.jpg)` }} />
      <img key={`m${k}`} className="backdrop-mirror" src={still ? `/art/${k}/willow-still.jpg` : `/art/${k}/willow.webp`} alt="" decoding="async" />
      <img key={k} className="backdrop-tree" src={still ? `/art/${k}/willow-still.jpg` : `/art/${k}/willow.webp`} alt="" decoding="async" />
      <div className="backdrop-veil" />
    </div>
  );
}

/** The little switch for the Notes background. */
export function ScenePicker({ scene = "willow", onPick }) {
  return (
    <div className="seg scene-pick" role="group" aria-label="Notes background">
      {SCENES.map((x) => <button key={x.id} aria-pressed={scene === x.id} onClick={() => onPick(x.id)}>{x.label}</button>)}
    </div>
  );
}

/* ---------- music: your Spotify playlists, played in the corner player ---------- */

export function MusicCorner({ space, saveSpace, nt, dockH = 380 }) {
  const [connected, setConnected] = useState(sp.isConnected());
  const [who, setWho] = useState(null);
  const [lists, setLists] = useState(null);
  const [err, setErr] = useState("");
  const [cid, setCid] = useState(space.spotifyClient || "");
  const [link, setLink] = useState("");
  const [copied, setCopied] = useState(false);
  const clientId = space.spotifyClient || "";
  const spot = useSpotify();
  const sync = spot.status === "ready" || spot.status === "loading";
  const phone = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);

  // Coming back from Spotify's sign-in page.
  useEffect(() => {
    if (!clientId) return;
    sp.finishLogin(clientId).then((r) => { if (r === "ok") { setConnected(true); nt.notify?.("Spotify connected."); retrySync(); } else if (r !== "none") setErr(r); });
  }, [clientId]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!connected) return;
    let off = false;
    Promise.all([sp.me(), sp.myPlaylists()]).then(([m, l]) => { if (!off) { setWho(m); setLists(l); setErr(""); } })
      .catch((e) => { if (!off) { if (e.message === "not connected") setConnected(false); else setErr(e.message); } });
    return () => { off = true; };
  }, [connected]);

  const play = (url, name) => {
    saveSpace({ spotify: url, spotifyName: name || "" });
    if (sync) playLink(url); else nt.setMusic(true);
  };
  const current = space.spotify;

  return (
    <section className="music-corner panel p-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="h2 flex items-center gap-2"><Music size={16} style={{ color: "var(--accent)" }} /> Music</h2>
        {connected && who && (
          <span className="flex items-center gap-2 muted" style={{ fontSize: "0.8125rem" }}>
            {who.image && <img src={who.image} alt="" style={{ width: 22, height: 22, borderRadius: 99 }} />}{who.name}
            <button className="btn btn-ghost btn-sm" title="Disconnect Spotify on this device" aria-label="Disconnect Spotify" onClick={() => { sp.disconnect(); setConnected(false); setLists(null); setWho(null); }}><LogOut size={13} /></button>
          </span>
        )}
      </div>
      {connected && !sp.hasSync() && !phone && (
        <div className="sync-ask">
          <span>Want it to pick up where you left off after a reload? <span className="muted">(Spotify Premium)</span></span>
          <button className="btn btn-sm btn-primary" onClick={() => sp.startLogin(clientId).catch((e) => setErr(e.message))}>Reconnect Spotify</button>
        </div>
      )}
      {sync ? <div className="now-wrap"><MusicDock height="auto" /></div> : current && (nt.music ? (
        <div className="now-wrap">
          <div className="flex items-center justify-between gap-2" style={{ fontSize: "0.8125rem" }}>
            <span className="muted">Now playing{space.spotifyName ? <> · <strong style={{ color: "var(--ink)" }}>{space.spotifyName}</strong></> : ""}</span>
            <button className="btn btn-ghost btn-sm" onClick={() => nt.setMusic(false)} title="Stop the music"><Square size={12} /> Stop</button>
          </div>
          <MusicDock height={dockH} />
        </div>
      ) : (
        <button className="now-playing" onClick={() => nt.setMusic(true)}>
          <Play size={14} /> <span><span className="muted" style={{ fontSize: "0.75rem" }}>Play again</span><br /><strong>{space.spotifyName || "Your Spotify pick"}</strong></span>
        </button>
      ))}
      {err && <p className="err" style={{ fontSize: "0.8125rem", margin: "8px 0 0" }}>{err}</p>}

      {connected ? (
        lists === null ? <p className="muted" style={{ fontSize: "0.875rem" }}>Loading your playlists…</p> : lists.length === 0 ? <p className="muted" style={{ fontSize: "0.875rem" }}>No playlists on your account yet.</p> : (
          <div className="playlists">
            {lists.map((p) => (
              <button key={p.id} className={`playlist ${current === p.url ? "is-on" : ""}`} onClick={() => play(p.url, p.name)} title={`Play ${p.name}`}>
                {p.image ? <span className="playlist-art"><img src={p.image} alt="" /></span> : <span className="playlist-blank"><Music size={18} /></span>}
                <span className="playlist-name">{p.name}</span>
              </button>
            ))}
          </div>
        )
      ) : clientId ? (
        <div className="mt-3 grid gap-2">
          <button className="btn btn-primary" style={{ justifySelf: "start" }} onClick={() => sp.startLogin(clientId).catch((e) => setErr(e.message))}>Connect my Spotify</button>
          <button className="linkish muted" style={{ fontSize: "0.75rem", justifySelf: "start" }} onClick={() => saveSpace({ spotifyClient: "" })}>Use a different Client ID</button>
        </div>
      ) : (
        <details className="mt-3 spotify-setup">
          <summary><strong>Connect your Spotify account</strong> <span className="muted">(once, about 2 minutes)</span></summary>
          <ol>
            <li>Go to <a href="https://developer.spotify.com/dashboard" target="_blank" rel="noreferrer">developer.spotify.com/dashboard</a>, sign in, and press <strong>Create app</strong>.</li>
            <li>Any name works. For <strong>Redirect URI</strong>, add exactly:
              <span className="flex items-center gap-1 mt-1"><code className="uri">{sp.redirectUri()}</code>
                <button className="btn btn-ghost btn-sm" aria-label="Copy" onClick={() => navigator.clipboard?.writeText(sp.redirectUri()).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500); })}>{copied ? <Check size={13} /> : <Copy size={13} />}</button></span>
              Tick <strong>Web API</strong>, then save.</li>
            <li>Open the app's settings, copy its <strong>Client ID</strong> and paste it here:</li>
          </ol>
          <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (cid.trim()) saveSpace({ spotifyClient: cid.trim() }); }}>
            <input className="inp" value={cid} onChange={(e) => setCid(e.target.value)} placeholder="Client ID" aria-label="Spotify Client ID" />
            <button className="btn btn-primary" disabled={!/^[0-9a-f]{32}$/i.test(cid.trim())}>Save</button>
          </form>
        </details>
      )}

      <form className="flex gap-2 mt-3" onSubmit={(e) => { e.preventDefault(); if (spotifyEmbed(link)) { play(link.trim(), ""); setLink(""); } }}>
        <input className="inp" value={link} onChange={(e) => setLink(e.target.value)} placeholder="Or paste any Spotify link" aria-label="Spotify link" />
        <button className="btn" disabled={!spotifyEmbed(link)}>Play</button>
      </form>
    </section>
  );
}
