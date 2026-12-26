/**
 * Signing in to Spotify from the site, so the study corner can show your own playlists.
 * It uses Spotify's sign-in for apps without a server (PKCE): you register a free app at developer.spotify.com once,
 * paste its Client ID here, and sign in. The sign-in stays in this browser only (each device signs in once).
 * Playing happens in Spotify's own player on the page; signed in to Spotify in the same browser, it plays whole songs.
 */
const KEY = "home:spotify";
const VERIFIER = "home:spotify-verifier";
// streaming + playback scopes let the site be a Spotify player of its own (Premium) and pick up where you left off
const SCOPES = "playlist-read-private playlist-read-collaborative user-read-private user-read-email streaming user-read-playback-state user-modify-playback-state user-read-currently-playing user-read-recently-played";

export const redirectUri = () => `${window.location.origin}/notes`;
const read = () => { try { return JSON.parse(localStorage.getItem(KEY)) || null; } catch { return null; } };
const write = (v) => (v ? localStorage.setItem(KEY, JSON.stringify(v)) : localStorage.removeItem(KEY));
export const isConnected = () => !!read()?.refresh;
export const disconnect = () => write(null);

const b64url = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

export async function startLogin(clientId) {
  const verifier = b64url(crypto.getRandomValues(new Uint8Array(48)));
  const challenge = b64url(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier)));
  sessionStorage.setItem(VERIFIER, verifier);
  const q = new URLSearchParams({
    client_id: clientId, response_type: "code", redirect_uri: redirectUri(), scope: SCOPES,
    code_challenge_method: "S256", code_challenge: challenge,
  });
  window.location.assign(`https://accounts.spotify.com/authorize?${q}`);
}

async function tokenCall(body) {
  const r = await fetch("https://accounts.spotify.com/api/token", {
    method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams(body),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error_description || j.error || `Spotify said ${r.status}`);
  return j;
}
const keep = (j, clientId, old) => {
  const v = { access: j.access_token, refresh: j.refresh_token || old?.refresh, exp: Date.now() + (j.expires_in || 3600) * 1000, clientId, scope: j.scope || old?.scope || "" };
  write(v);
  return v;
};

/** Back from Spotify's sign-in page: swap the code for a sign-in. -> "ok" | "none" | error message */
export async function finishLogin(clientId) {
  const q = new URLSearchParams(window.location.search);
  const code = q.get("code"), err = q.get("error");
  if (!code && !err) return "none";
  window.history.replaceState(null, "", "/notes");
  if (err) return err === "access_denied" ? "You said no on Spotify's page, so nothing was connected." : `Spotify: ${err}`;
  const verifier = sessionStorage.getItem(VERIFIER);
  sessionStorage.removeItem(VERIFIER);
  if (!verifier || !clientId) return "That sign-in didn't finish. Try Connect again.";
  try {
    keep(await tokenCall({ client_id: clientId, grant_type: "authorization_code", code, redirect_uri: redirectUri(), code_verifier: verifier }), clientId);
    return "ok";
  } catch (e) { return e.message; }
}

async function access() {
  const t = read();
  if (!t?.refresh) throw new Error("not connected");
  if (t.exp > Date.now() + 60_000) return t.access;
  return keep(await tokenCall({ client_id: t.clientId, grant_type: "refresh_token", refresh_token: t.refresh }), t.clientId, t).access;
}
/** Signed-in call to Spotify's Web API. Returns the JSON, or null when Spotify sends nothing back. */
export async function api(method, path, body) {
  const go = async () => fetch(`https://api.spotify.com/v1${path}`, {
    method, body: body ? JSON.stringify(body) : undefined,
    headers: { Authorization: `Bearer ${await access()}`, ...(body ? { "Content-Type": "application/json" } : {}) },
  });
  let r = await go();
  if (r.status === 401) { const t = read(); if (t) write({ ...t, exp: 0 }); r = await go(); }
  const txt = r.status === 204 ? "" : await r.text().catch(() => "");
  let j = null;
  try { j = txt ? JSON.parse(txt) : null; } catch { j = null; }
  if (!r.ok) {
    const msg = j?.error?.message || "";
    const e = new Error(r.status === 403
      ? (/premium/i.test(msg) || j?.error?.reason === "PREMIUM_REQUIRED" ? "That needs Spotify Premium." : "Spotify didn't allow it. In your Spotify app's settings, add your Spotify email under User Management.")
      : msg || `Spotify said ${r.status}`);
    e.status = r.status; e.reason = j?.error?.reason;
    throw e;
  }
  return j;
}
const get = (path) => api("GET", path);
export const token = () => access();
/** Signed in with the scopes the site's own player needs (older sign-ins don't have them). */
export const hasSync = () => (read()?.scope || "").split(/\s+/).includes("streaming");

export const me = () => get("/me").then((j) => ({ name: j.display_name || j.id, image: j.images?.[0]?.url || "" }));
/** Your playlists (made or followed), up to 100. */
export async function myPlaylists() {
  const out = [];
  for (let path = "/me/playlists?limit=50"; path && out.length < 100;) {
    const j = await get(path);
    (j.items || []).filter(Boolean).forEach((p) => out.push({ id: p.id, name: p.name, url: p.external_urls?.spotify || `https://open.spotify.com/playlist/${p.id}`, image: p.images?.[0]?.url || "", count: p.tracks?.total ?? p.items?.total ?? null, owner: p.owner?.display_name || "" }));
    path = j.next ? j.next.replace("https://api.spotify.com/v1", "") : "";
  }
  return out;
}
