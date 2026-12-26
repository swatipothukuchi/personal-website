/*
 * Google Calendar: every event on this site is copied into your Google Calendar ("primary"),
 * and kept up to date when you edit or delete it here. One way only: changes made in Google
 * stay in Google (until the event is changed here again).
 *
 * Access comes from the Google account you sign in with. Google's access tokens last an hour,
 * so after that the site asks again (one click) before syncing more.
 * Each copied event is tagged with this site's event id, so any device that is connected can
 * catch up: add what's missing, update what changed, delete what was deleted here.
 */
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { GoogleAuthProvider, reauthenticateWithPopup, linkWithPopup } from "firebase/auth";
import { auth } from "../firebase";
import { addDays, ISO, todayISO } from "./util";
import { minutesOf } from "./DaySchedule";

const SCOPE = "https://www.googleapis.com/auth/calendar.events";
const API = "https://www.googleapis.com/calendar/v3/calendars/primary/events";
const KEY = "home:gcalToken";
const TAG = "homedash";
const PAST_DAYS = 60; // older events aren't copied (or cleaned up)

/* ---- the access token, kept for this browser tab ---- */
let token = null;
try { token = JSON.parse(sessionStorage.getItem(KEY)); } catch { /* none */ }
const listeners = new Set();
const emit = () => listeners.forEach((f) => f());
const valid = () => !!(token && token.exp > Date.now() + 60000);
const setToken = (t) => { token = t; t ? sessionStorage.setItem(KEY, JSON.stringify(t)) : sessionStorage.removeItem(KEY); emit(); };

let asking = null;
/** Opens Google's sign-in popup asking for calendar access. Call it straight from a click. */
export function connectGoogle() {
  if (valid()) return Promise.resolve(true);
  if (asking) return asking;
  const user = auth?.currentUser;
  if (!user) return Promise.resolve(false);
  const provider = new GoogleAuthProvider();
  provider.addScope(SCOPE);
  provider.setCustomParameters({ login_hint: user.email || "" });
  const hasGoogle = user.providerData.some((p) => p.providerId === "google.com");
  asking = (hasGoogle ? reauthenticateWithPopup(user, provider) : linkWithPopup(user, provider))
    .then((r) => {
      const cred = GoogleAuthProvider.credentialFromResult(r);
      if (!cred?.accessToken) throw new Error("no token");
      setToken({ v: cred.accessToken, exp: Date.now() + 55 * 60000 });
      return true;
    })
    .catch((e) => {
      console.error(e);
      if (e?.code === "auth/user-mismatch") throw new Error("Pick the same Google account you sign in to this site with.");
      if (e?.code === "auth/popup-closed-by-user" || e?.code === "auth/cancelled-popup-request") return false;
      if (e?.code === "auth/popup-blocked") throw new Error("Your browser blocked the Google popup. Allow popups for this site and try again.");
      throw new Error("Google didn't give calendar access. Try again.");
    })
    .finally(() => { asking = null; });
  return asking;
}
export const forgetGoogle = () => setToken(null);
export function useGoogleToken() {
  return useSyncExternalStore((f) => { listeners.add(f); const t = setInterval(f, 30000); return () => { listeners.delete(f); clearInterval(t); }; }, valid);
}

/* ---- turning a site event into a Google event ---- */
const pad = (n) => String(n).padStart(2, "0");
const at = (date, mins) => `${date}T${pad(Math.floor(mins / 60) % 24)}:${pad(mins % 60)}:00`;
const zone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;
const endOf = (e) => (ISO.test(e.end || "") && e.end >= e.start ? e.end : e.start);

export function googleBody(e) {
  const end = endOf(e);
  const s = minutesOf(e.time), f = minutesOf(e.endTime);
  let start, finish;
  if (s == null) { // all day; Google's end date is the day after
    start = { date: e.start };
    finish = { date: addDays(end, 1) };
  } else { // with a time; no end time means an hour
    const days = Math.round((new Date(`${end}T12:00`) - new Date(`${e.start}T12:00`)) / 86400000);
    let endTotal = days * 1440 + (f != null ? f : s + 60);
    if (endTotal <= s) endTotal += 1440; // "11pm to 1am" ends the next day
    start = { dateTime: at(e.start, s), timeZone: zone() };
    finish = { dateTime: at(addDays(e.start, Math.floor(endTotal / 1440)), endTotal % 1440), timeZone: zone() };
  }
  const kind = e.kind && e.kind !== "Event" ? `${e.kind}. ` : "";
  return {
    summary: e.title || "Event",
    location: e.location || undefined,
    description: `${kind}${e.notes || ""}`.trim() || undefined,
    start, end: finish,
    extendedProperties: { private: { [TAG]: "1", homedashId: e.id } },
  };
}
/** Changes when anything Google shows changes, so edits here get copied. */
export const signature = (e) => JSON.stringify([e.title, e.kind, e.start, e.end, e.time, e.endTime, e.location, e.notes]);

/* ---- talking to Google ---- */
async function call(url, opts = {}) {
  const r = await fetch(url, { ...opts, headers: { Authorization: `Bearer ${token?.v}`, "Content-Type": "application/json", ...(opts.headers || {}) } });
  if (r.status === 401) { setToken(null); throw Object.assign(new Error("expired"), { expired: true }); }
  if (r.status === 404 || r.status === 410) return null;
  if (!r.ok) {
    const body = await r.text();
    const err = new Error(body);
    if (r.status === 403 && /accessNotConfigured|has not been used|is disabled/i.test(body)) err.notEnabled = true;
    throw err;
  }
  return r.status === 204 ? {} : r.json();
}
async function listOurs() {
  const out = [];
  let page = "";
  const from = new Date(); from.setDate(from.getDate() - PAST_DAYS - 2);
  do {
    const q = new URLSearchParams({ privateExtendedProperty: `${TAG}=1`, timeMin: from.toISOString(), maxResults: "2500", showDeleted: "false", singleEvents: "true" });
    if (page) q.set("pageToken", page);
    const r = await call(`${API}?${q}`);
    out.push(...(r?.items || []));
    page = r?.nextPageToken || "";
  } while (page);
  return out;
}

/**
 * Brings Google in line with the site's events. update(id, patch) saves gcalId / gcalSig on an event.
 * Returns { done, problem }.
 */
export async function reconcile(events, update) {
  const cutoff = addDays(todayISO(), -PAST_DAYS);
  const mine = events.filter((e) => ISO.test(e.start || "") && endOf(e) >= cutoff);
  const theirs = await listOurs();
  const byId = new Map();
  theirs.forEach((g) => { const id = g.extendedProperties?.private?.homedashId; if (id && !byId.has(id)) byId.set(id, g); else if (id) call(`${API}/${g.id}`, { method: "DELETE" }).catch(() => {}); }); // a copy made twice
  const ids = new Set(events.map((e) => e.id));
  let done = 0;
  for (const e of mine) {
    const sig = signature(e);
    const g = byId.get(e.id);
    if (g && e.gcalId === g.id && e.gcalSig === sig) continue;
    let res;
    if (g) res = await call(`${API}/${g.id}`, { method: "PUT", body: JSON.stringify(googleBody(e)) });
    else res = await call(API, { method: "POST", body: JSON.stringify(googleBody(e)) });
    if (res?.id) { await update(e.id, { gcalId: res.id, gcalSig: sig }); done++; }
  }
  // deleted here (or moved to long ago): delete there
  for (const [id, g] of byId) if (!ids.has(id)) { await call(`${API}/${g.id}`, { method: "DELETE" }); done++; }
  return done;
}

/** Waiting = events that Google doesn't have yet, or that changed since. */
export const waitingCount = (events) => {
  const cutoff = addDays(todayISO(), -PAST_DAYS);
  return events.filter((e) => ISO.test(e.start || "") && endOf(e) >= cutoff && (!e.gcalId || e.gcalSig !== signature(e))).length;
};

/**
 * Runs in the shell. When Google Calendar is turned on and this tab has access, keeps Google in step.
 * Returns { on, connected, waiting, busy, problem }.
 */
export function useGoogleSync(events, eventsApi, on, notify) {
  const connected = useGoogleToken();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const running = useRef(false), again = useRef(false), latest = useRef(events);
  latest.current = events;
  const sig = events.map((e) => `${e.id}:${signature(e)}:${e.gcalId || ""}:${e.gcalSig || ""}`).join("|");

  useEffect(() => {
    if (!on || !connected) return;
    const t = setTimeout(async function run() {
      if (running.current) { again.current = true; return; }
      running.current = true; setBusy(true);
      try {
        await reconcile(latest.current, (id, patch) => eventsApi.update(id, patch));
        setProblem("");
      } catch (e) {
        if (e.expired) setProblem("");
        else if (e.notEnabled) setProblem("The Google Calendar API is turned off for this site's Google Cloud project. Turn it on (see the steps below), then click Sync now.");
        else { console.error(e); setProblem("Google Calendar didn't take the last change. It'll try again on the next one."); }
      } finally {
        running.current = false; setBusy(false);
        if (again.current) { again.current = false; setTimeout(run, 1500); }
      }
    }, 1500);
    return () => clearTimeout(t);
  }, [on, connected, sig]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { if (problem) notify?.(problem, "bad"); }, [problem]); // eslint-disable-line react-hooks/exhaustive-deps
  return { on, connected, waiting: on ? waitingCount(events) : 0, busy, problem };
}

/** Call at the start of a click that adds or changes an event: if access ran out, asks again right away. */
export function refreshOnClick(on) {
  if (on && !valid() && auth?.currentUser) connectGoogle().catch(() => {});
}
