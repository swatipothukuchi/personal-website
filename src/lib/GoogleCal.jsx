import { useState } from "react";
import { CalendarCheck2, RefreshCw } from "lucide-react";
import { connectGoogle, forgetGoogle } from "./gcal";
import { CLOUD } from "../firebase";

const PROJECT = import.meta.env.VITE_FIREBASE_PROJECT_ID || "";

function useConnect(notify) {
  const [busy, setBusy] = useState(false);
  const go = (then) => {
    setBusy(true);
    connectGoogle() // opened straight from the click, so the popup isn't blocked
      .then((ok) => ok && then?.())
      .catch((e) => notify(e.message, "bad"))
      .finally(() => setBusy(false));
  };
  return [busy, go];
}

/** On the Calendar page: how syncing is going, and a button when Google needs a click. */
export function GoogleStatus({ g, notify }) {
  const [busy, go] = useConnect(notify);
  if (!g?.on) return null;
  if (!g.connected) return (
    <button className="btn btn-sm" onClick={() => go()} disabled={busy} title="Google's access lasts an hour. This asks again.">
      <CalendarCheck2 size={14} /> {g.waiting ? `Reconnect Google Calendar · ${g.waiting} waiting` : "Reconnect Google Calendar"}
    </button>
  );
  return <span className="muted flex items-center gap-1" style={{ fontSize: "0.8125rem" }}><CalendarCheck2 size={14} /> {g.busy || g.waiting ? "Copying to Google Calendar…" : "In sync with Google Calendar"}</span>;
}

/** In Settings: turn it on or off. */
export function GoogleSettings({ g, look, saveLook, notify }) {
  const [busy, go] = useConnect(notify);
  if (!CLOUD) return null;
  const on = !!look.gcal;
  return (
    <section className="panel p-4">
      <h2 className="h2">Google Calendar</h2>
      <p className="muted" style={{ fontSize: "0.875rem" }}>
        Copies every event on your calendar here (including trips and interviews) into your Google Calendar, and keeps those copies up to date when you change or delete them here.
        It only goes one way: edits you make in Google aren't copied back, and a copy you delete in Google comes back.
      </p>
      {on ? (
        <>
          <p style={{ fontSize: "0.875rem" }}>
            <strong>On.</strong>{" "}
            {g.connected ? (g.busy || g.waiting ? "Copying now…" : "Everything is in Google Calendar.") : `This browser needs a click to reach Google${g.waiting ? ` (${g.waiting} waiting)` : ""}. Google's access lasts an hour at a time.`}
          </p>
          {g.problem && <p style={{ fontSize: "0.875rem", color: "var(--bad)" }}>{g.problem}</p>}
          <div className="flex flex-wrap gap-2">
            {!g.connected && <button className="btn btn-primary btn-sm" disabled={busy} onClick={() => go()}><RefreshCw size={14} /> Connect this browser</button>}
            <button className="btn btn-sm" onClick={() => { saveLook({ gcal: false }, "Google Calendar sync is off. Copies already in Google stay there."); forgetGoogle(); }}>Turn off</button>
          </div>
        </>
      ) : (
        <button className="btn btn-primary btn-sm" disabled={busy} onClick={() => go(() => saveLook({ gcal: true }, "Google Calendar sync is on. Copying your events now."))}><CalendarCheck2 size={14} /> Turn on</button>
      )}
      <details className="mt-3" style={{ fontSize: "0.8125rem" }}>
        <summary className="muted" style={{ cursor: "pointer" }}>First time? One setting in Google Cloud</summary>
        <ol className="muted" style={{ paddingLeft: "1.2rem", marginTop: 6 }}>
          <li>Open <a href={`https://console.cloud.google.com/apis/library/calendar-json.googleapis.com${PROJECT ? `?project=${PROJECT}` : ""}`} target="_blank" rel="noreferrer" style={{ color: "var(--accent)" }}>Google Calendar API</a> (signed in as you) and click <strong>Enable</strong>.</li>
          <li>Come back and click Turn on. If Google says it hasn't verified the app, click <strong>Advanced</strong>, then <strong>Go to</strong> the site. It's your own project, so that's expected.</li>
        </ol>
      </details>
    </section>
  );
}
