import { useEffect, useState } from "react";
import { Play, Pause, SkipBack, SkipForward, Volume2, Music, X } from "lucide-react";
import * as sp from "./spotify";
import { SITE_NAME } from "../firebase";

/**
 * The site as a Spotify player of its own (Spotify's Web Playback SDK, needs Premium).
 * When the page opens it finds what you were last listening to: on another device right now,
 * or here before you reloaded. One tap on Resume carries on with that song, at that spot, in that playlist.
 * Phones' browsers can't run Spotify's player, so they keep using the regular Spotify box.
 */

const SAVED = "home:spotify-last";
const NOSYNC = "home:spotify-nosync";
const VOL = "home:spotify-vol";

const st = {
  status: "off", // off | loading | ready | error
  deviceId: null, here: false, track: null, paused: true, position: 0, duration: 0, at: 0,
  context: null, last: null, error: "", volume: 0.6,
};
const subs = new Set();
const set = (p) => { Object.assign(st, p); subs.forEach((f) => f()); };
let player = null, booting = false;

export function useSpotify() {
  const [, bump] = useState(0);
  useEffect(() => { const f = () => bump((n) => n + 1); subs.add(f); return () => subs.delete(f); }, []);
  return st;
}

const onPhone = () => /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
/** Whether this browser should try to be a Spotify player. */
export const canSync = () => sp.isConnected() && sp.hasSync() && !onPhone() && !localStorage.getItem(NOSYNC);

const loadSdk = () => new Promise((res, rej) => {
  if (window.Spotify) return res();
  window.onSpotifyWebPlaybackSDKReady = res;
  const s = document.createElement("script");
  s.src = "https://sdk.scdn.co/spotify-player.js";
  s.async = true;
  s.onerror = () => rej(new Error("Couldn't load Spotify's player."));
  document.head.appendChild(s);
});
const trackOf = (t) => t && ({
  uri: t.uri, name: t.name, artists: (t.artists || []).map((a) => a.name).join(", "),
  image: t.album?.images?.[0]?.url || "", album: t.album?.name || "",
});
const readSaved = () => { try { return JSON.parse(localStorage.getItem(SAVED)) || null; } catch { return null; } };
let lastSave = 0;
const save = (force) => {
  if (!st.here || !st.track) return;
  if (!force && Date.now() - lastSave < 4000) return;
  lastSave = Date.now();
  localStorage.setItem(SAVED, JSON.stringify({ track: st.track, context: st.context, position: livePos(), duration: st.duration, at: Date.now() }));
};
export const livePos = () => (st.paused ? st.position : Math.min(st.duration || Infinity, st.position + (Date.now() - st.at)));

function fail(msg, { noSync } = {}) {
  if (noSync) localStorage.setItem(NOSYNC, "1");
  set({ status: "error", error: msg, here: false });
  try { player?.disconnect(); } catch { /* already gone */ }
  player = null;
}

export async function boot() {
  if (player || booting || !canSync()) return;
  booting = true;
  set({ status: "loading", error: "" });
  try { await loadSdk(); } catch (e) { booting = false; return fail(e.message); }
  const volume = Number(localStorage.getItem(VOL)) || 0.6;
  player = new window.Spotify.Player({
    name: `${SITE_NAME || "My"} site`,
    getOAuthToken: (cb) => { sp.token().then(cb).catch(() => fail("Spotify needs you to connect again.")); },
    volume,
  });
  player.addListener("ready", ({ device_id }) => { set({ status: "ready", deviceId: device_id, volume }); findLast(); });
  player.addListener("not_ready", () => set({ here: false }));
  player.addListener("account_error", () => fail("Picking up where you left off needs Spotify Premium, so the regular player is used.", { noSync: true }));
  player.addListener("authentication_error", () => fail("Spotify needs you to connect again."));
  player.addListener("initialization_error", ({ message }) => fail(`This browser can't run Spotify's player (${message}).`, { noSync: true }));
  player.addListener("playback_error", ({ message }) => set({ error: message }));
  player.addListener("player_state_changed", (s) => {
    if (!s) { save(true); set({ here: false }); return; }
    const t = trackOf(s.track_window?.current_track);
    set({ here: true, track: t || st.track, paused: s.paused, position: s.position, duration: s.duration, at: Date.now(), context: s.context?.uri || st.context, error: "", last: null });
    save(s.paused);
  });
  const ok = await player.connect();
  booting = false;
  if (!ok) fail("Couldn't start Spotify's player.");
}

if (typeof window !== "undefined") {
  window.addEventListener("pagehide", () => save(true));
  setInterval(() => save(false), 5000);
}

/** What you were last listening to, ready for Resume. */
async function findLast() {
  try {
    const now = await sp.api("GET", "/me/player");
    if (now?.item) {
      const last = { from: "player", track: trackOf(now.item), context: now.context?.uri || null, position: now.progress_ms || 0, duration: now.item.duration_ms,
        device: now.device?.id !== st.deviceId ? now.device?.name : "", playing: !!now.is_playing };
      return set({ last, track: last.track, position: last.position, duration: last.duration, paused: true, at: Date.now() });
    }
    const saved = readSaved();
    const recent = (await sp.api("GET", "/me/player/recently-played?limit=1").catch(() => null))?.items?.[0];
    const recentAt = recent ? Date.parse(recent.played_at) : 0;
    const last = saved && (!recent || saved.at >= recentAt - 60_000)
      ? { from: "saved", track: saved.track, context: saved.context, position: saved.position || 0, duration: saved.duration }
      : recent ? { from: "recent", track: trackOf(recent.track), context: recent.context?.uri || null, position: 0, duration: recent.track.duration_ms } : null;
    if (last) set({ last, track: last.track, position: last.position, duration: last.duration, paused: true, at: Date.now() });
  } catch (e) { set({ error: e.message }); }
}

const playOn = (body) => sp.api("PUT", `/me/player/play?device_id=${st.deviceId}`, body);

/** Carry on with the last song. Call it straight from a click, so the browser lets the sound start. */
export async function resume() {
  if (!player) return;
  player.activateElement?.();
  if (st.here) return player.resume();
  const L = st.last;
  try {
    if (L?.from === "player") {
      try { await sp.api("PUT", "/me/player", { device_ids: [st.deviceId], play: true }); return; } catch { /* fall through and start it ourselves */ }
    }
    if (!L?.track) return;
    if (L.context && !/:artist:/.test(L.context)) {
      try { await playOn({ context_uri: L.context, offset: { uri: L.track.uri }, position_ms: Math.floor(L.position || 0) }); return; } catch { /* the song may not be in that playlist any more */ }
    }
    await playOn({ uris: [L.track.uri], position_ms: Math.floor(L.position || 0) });
  } catch (e) { set({ error: e.message }); }
}

/** Play any Spotify link here (playlist, album, artist, song, episode). */
export async function playLink(url) {
  if (!player) return false;
  player.activateElement?.();
  const s = String(url || "");
  const m = s.match(/^spotify:(playlist|album|track|artist|show|episode):([A-Za-z0-9]+)/) || s.match(/open\.spotify\.com\/(?:intl-[a-z-]+\/)?(?:embed\/)?(playlist|album|track|artist|show|episode)\/([A-Za-z0-9]+)/);
  if (!m) return false;
  const uri = `spotify:${m[1]}:${m[2]}`;
  try { await playOn(m[1] === "track" || m[1] === "episode" ? { uris: [uri] } : { context_uri: uri }); return true; }
  catch (e) { set({ error: e.message }); return false; }
}

export const toggle = () => { if (!player) return; player.activateElement?.(); return st.here ? player.togglePlay() : resume(); };
export const pause = () => player?.pause();
export const next = () => player?.nextTrack();
export const prev = () => player?.previousTrack();
export const seek = (ms) => { if (!player || !st.here) return; set({ position: ms, at: Date.now() }); player.seek(ms); };
export const setVolume = (v) => { set({ volume: v }); localStorage.setItem(VOL, String(v)); player?.setVolume(v); };
/** After connecting again with the new permissions, try the site's own player once more. */
export const retrySync = () => { localStorage.removeItem(NOSYNC); boot(); };

const clock = (ms) => { const s = Math.max(0, Math.floor((ms || 0) / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; };

/** The player itself: cover, song, scrubber and buttons. */
export function SpotifyDeck() {
  const s = useSpotify();
  const [, tick] = useState(0);
  useEffect(() => { if (s.paused) return undefined; const t = setInterval(() => tick((n) => n + 1), 500); return () => clearInterval(t); }, [s.paused]);
  const pos = livePos();
  if (s.status === "loading") return <div className="deck deck-empty muted">Starting Spotify…</div>;
  if (!s.track) return <div className="deck deck-empty muted"><Music size={18} /> Pick a playlist to start.</div>;
  const away = !s.here && s.last;
  return (
    <div className="deck">
      <div className="deck-art">{s.track.image ? <img src={s.track.image} alt="" /> : <Music size={28} />}</div>
      <div className="deck-meta">
        {away && <span className="deck-note">{s.last.device ? `${s.last.playing ? "Playing" : "Paused"} on ${s.last.device}` : "Where you left off"}</span>}
        <strong title={s.track.name}>{s.track.name}</strong>
        <span className="muted" title={s.track.artists}>{s.track.artists}</span>
      </div>
      <div className="deck-scrub">
        <span>{clock(pos)}</span>
        <input type="range" min={0} max={s.duration || 1} step={1000} value={Math.min(pos, s.duration || 0)} disabled={!s.here}
          onChange={(e) => seek(Number(e.target.value))} aria-label="Position in the song" style={{ "--p": `${s.duration ? (pos / s.duration) * 100 : 0}%` }} />
        <span>{clock(s.duration)}</span>
      </div>
      <div className="deck-btns">
        <button className="tb" onClick={prev} disabled={!s.here} aria-label="Previous song"><SkipBack size={18} /></button>
        <button className="deck-play" onClick={toggle} aria-label={s.here && !s.paused ? "Pause" : away ? "Resume here" : "Play"}>
          {s.here && !s.paused ? <Pause size={22} /> : <Play size={22} style={{ marginLeft: 2 }} />}
        </button>
        <button className="tb" onClick={next} disabled={!s.here} aria-label="Next song"><SkipForward size={18} /></button>
      </div>
      {away && <p className="deck-hint muted">Tap play to carry on{s.last.position > 5000 ? ` from ${clock(s.last.position)}` : ""}{s.last.device ? ` (moves it from ${s.last.device} to here)` : ""}.</p>}
      <label className="deck-vol"><Volume2 size={14} aria-hidden="true" />
        <input type="range" min={0} max={1} step={0.05} value={s.volume} onChange={(e) => setVolume(Number(e.target.value))} aria-label="Volume" style={{ "--p": `${s.volume * 100}%` }} />
      </label>
      {s.error && <p className="err" style={{ fontSize: "0.75rem", margin: 0 }}>{s.error}</p>}
    </div>
  );
}

/** The small bar while you're on another page: song, play/pause, a way back to Notes. */
export function DeckPill({ goNotes }) {
  const s = useSpotify();
  if (s.status !== "ready" || !s.here || !s.track) return null;
  return (
    <div className="music-pill no-print" role="region" aria-label="Now playing">
      <button type="button" className="tb" onClick={toggle} aria-label={s.paused ? "Play" : "Pause"}>{s.paused ? <Play size={14} /> : <Pause size={14} />}</button>
      <button className="linkish" onClick={goNotes} title="Show the player in Notes">{s.track.name}<span className="muted"> · {s.track.artists}</span></button>
      {!s.paused && <button type="button" className="tb" title="Pause" aria-label="Stop the music" onClick={pause}><X size={14} /></button>}
    </div>
  );
}
