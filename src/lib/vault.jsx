import { useEffect, useMemo, useRef, useState } from "react";
import { Lock, Eye, EyeOff } from "lucide-react";
import { Modal } from "./ui";

/**
 * Private notes.
 *
 * A private note's title and words are encrypted in this browser (AES-256-GCM) with a key made from
 * your passphrase (PBKDF2, 600,000 rounds) before anything is saved. The database only ever holds
 * scrambled text plus a random salt. The passphrase and key are never saved or sent anywhere;
 * the key lives in memory until you lock, reload, or leave the site idle.
 * Forget the passphrase and those notes can't be opened by anyone.
 */

const ITER = 600_000;
const IDLE_MS = 10 * 60 * 1000; // lock after 10 minutes with no typing, clicking or scrolling
const SECRET = ["title", "html", "text"];
const CHECK = "private notes check";

const te = new TextEncoder(), td = new TextDecoder();
const b64 = (buf) => {
  const a = new Uint8Array(buf);
  let s = "";
  for (let i = 0; i < a.length; i += 0x8000) s += String.fromCharCode(...a.subarray(i, i + 0x8000));
  return btoa(s);
};
const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

async function deriveKey(pass, salt, iterations) {
  const base = await crypto.subtle.importKey("raw", te.encode(pass.normalize("NFKC")), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey({ name: "PBKDF2", salt: unb64(salt), iterations, hash: "SHA-256" }, base,
    { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
}
async function seal(key, obj) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, te.encode(JSON.stringify(obj)));
  return { v: 1, iv: b64(iv), ct: b64(ct) };
}
async function unseal(key, box) {
  const pt = await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(box.iv) }, key, unb64(box.ct));
  return JSON.parse(td.decode(pt));
}
const secretOf = (o) => ({ title: o.title || "", html: o.html || "", text: o.text || "" });
const without = (o, keys) => Object.fromEntries(Object.entries(o).filter(([k]) => !keys.includes(k)));

/**
 * Wraps the notes collection. Pages get notes with private ones already opened (or marked locked),
 * and saving a private note encrypts it on the way out.
 */
export function useVault([items, api, loaded], [meta, saveMeta, metaReady], notify) {
  const [key, setKeyState] = useState(null);
  const keyRef = useRef(null);
  const plainRef = useRef({}); // id -> { ct, title, html, text } for private notes, only while unlocked
  const ownCts = useRef(new Set()); // what we just wrote, so our own echo doesn't overwrite newer typing
  const queue = useRef(Promise.resolve());
  const itemsRef = useRef(items);
  itemsRef.current = items;
  const [, rerender] = useState(0);
  const status = !metaReady ? "loading" : !meta?.check ? "none" : key ? "open" : "locked";

  const setKey = (k) => { keyRef.current = k; setKeyState(k); };
  const lock = () => { setKey(null); plainRef.current = {}; ownCts.current.clear(); rerender((n) => n + 1); };

  // Open private notes that are new or were changed on another device.
  useEffect(() => {
    if (!key) return;
    let live = true;
    (async () => {
      let changed = false;
      for (const n of items) {
        if (!n.private || !n.enc) continue;
        const have = plainRef.current[n.id];
        if (have && (have.ct === n.enc.ct || ownCts.current.has(n.enc.ct))) continue;
        try { plainRef.current[n.id] = { ct: n.enc.ct, ...secretOf(await unseal(key, n.enc)) }; }
        catch { plainRef.current[n.id] = { ct: n.enc.ct, bad: true, ...secretOf({}) }; }
        changed = true;
      }
      if (live && changed) rerender((n) => n + 1);
    })();
    return () => { live = false; };
  }, [key, items]);

  // Lock by itself after a while with nothing happening.
  useEffect(() => {
    if (!key) return;
    let last = Date.now();
    const touch = () => { last = Date.now(); };
    const check = () => { if (Date.now() - last > IDLE_MS) { lock(); notify?.("Private notes locked."); } };
    const evs = ["keydown", "pointerdown", "wheel", "touchstart"];
    evs.forEach((e) => window.addEventListener(e, touch, { passive: true }));
    document.addEventListener("visibilitychange", check);
    const t = setInterval(check, 20_000);
    return () => { evs.forEach((e) => window.removeEventListener(e, touch)); document.removeEventListener("visibilitychange", check); clearInterval(t); };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps

  const unlockWith = async (k) => {
    for (const n of itemsRef.current) {
      if (!n.private || !n.enc) continue;
      try { plainRef.current[n.id] = { ct: n.enc.ct, ...secretOf(await unseal(k, n.enc)) }; }
      catch { plainRef.current[n.id] = { ct: n.enc.ct, bad: true, ...secretOf({}) }; }
    }
    setKey(k);
  };

  const create = async (pass) => {
    if (!metaReady || meta?.check) return false; // never replace a passphrase that's already set up
    const salt = b64(crypto.getRandomValues(new Uint8Array(16)));
    const k = await deriveKey(pass, salt, ITER);
    const check = await seal(k, { check: CHECK });
    const ok = await saveMeta({ salt, iter: ITER, check });
    if (ok === false) return false;
    await unlockWith(k);
    return true;
  };
  /**
   * Forgot the passphrase: nothing can open the old private notes, so delete them and clear the
   * passphrase so a new one can be made. Normal notes aren't touched.
   */
  const startOver = async () => {
    if (!metaReady) return false;
    const old = itemsRef.current.filter((n) => n.private);
    for (const n of old) { const ok = await api.remove(n.id); if (ok === false) return false; }
    const ok = await saveMeta({ salt: null, iter: null, check: null });
    if (ok === false) return false;
    lock();
    return true;
  };
  const unlock = async (pass) => {
    if (!meta?.check) return false;
    const k = await deriveKey(pass, meta.salt, meta.iter || ITER);
    try { if ((await unseal(k, meta.check)).check !== CHECK) return false; } catch { return false; }
    await unlockWith(k);
    return true;
  };

  /** Encrypt and save, one at a time so two quick saves can't undo each other. */
  const write = (id, extra, ok) => {
    const job = queue.current.then(async () => {
      const k = keyRef.current;
      if (!k) { notify?.("Private notes are locked, so that wasn't saved. Unlock and try again.", "bad"); return false; }
      const box = await seal(k, secretOf(plainRef.current[id] || {}));
      ownCts.current.add(box.ct);
      if (plainRef.current[id]) plainRef.current[id].ct = box.ct;
      return api.update(id, { ...extra, enc: box }, ok);
    });
    queue.current = job.catch(() => {});
    return job;
  };

  const wapi = useMemo(() => ({
    ...api,
    update: (id, patch, ok) => {
      const raw = itemsRef.current.find((x) => x.id === id);
      if (!raw?.private) return api.update(id, patch, ok);
      const rest = without(patch, [...SECRET, "onDay"]);
      if (!SECRET.some((k) => k in patch)) return api.update(id, rest, ok);
      if (!keyRef.current || !plainRef.current[id] || plainRef.current[id].bad) {
        notify?.("Private notes are locked, so that wasn't saved. Unlock and try again.", "bad");
        return Promise.resolve(false);
      }
      plainRef.current[id] = { ...plainRef.current[id], ...secretOf({ ...plainRef.current[id], ...patch }) };
      rerender((n) => n + 1);
      return write(id, rest, ok);
    },
  }), [api, notify]); // eslint-disable-line react-hooks/exhaustive-deps

  const addPrivate = async (data) => {
    const k = keyRef.current;
    if (!k) return null;
    const secret = secretOf(data);
    const enc = await seal(k, secret);
    ownCts.current.add(enc.ct);
    const id = await api.add({ ...without(data, SECRET), title: "", html: "", text: "", onDay: false, private: true, enc });
    if (id) { plainRef.current[id] = { ct: enc.ct, ...secret }; rerender((n) => n + 1); }
    return id;
  };
  const makePrivate = async (note) => {
    const k = keyRef.current;
    if (!k) return false;
    const secret = secretOf(note);
    const enc = await seal(k, secret);
    ownCts.current.add(enc.ct);
    plainRef.current[note.id] = { ct: enc.ct, ...secret };
    return api.update(note.id, { private: true, enc, title: "", html: "", text: "", onDay: false }, "Now private. Only your passphrase opens it.");
  };
  const makePublic = async (note) => {
    const p = plainRef.current[note.id];
    if (!keyRef.current || !p || p.bad) return false;
    const ok = await api.update(note.id, { private: false, enc: null, ...secretOf(p), updatedAt: Date.now() }, "It's a normal note again.");
    if (ok) delete plainRef.current[note.id];
    return ok;
  };

  const notes = items.map((n) => {
    if (!n.private) return n;
    const p = plainRef.current[n.id];
    if (key && p && !p.bad) return { ...n, ...secretOf(p), onDay: false };
    return { ...n, ...secretOf({}), onDay: false, locked: true, unreadable: !!(key && p?.bad) };
  });

  const privateCount = items.filter((n) => n.private).length;
  return { status, ready: metaReady, notes: [notes, wapi, loaded], create, unlock, lock, startOver, privateCount, addPrivate, makePrivate, makePublic };
}

/* ---------- asking for the passphrase ---------- */

/** The passphrase form: makes one the first time, then unlocks. */
export function PassForm({ vault, onDone, autoFocus = true }) {
  const making = vault.status === "none";
  const [pass, setPass] = useState("");
  const [again, setAgain] = useState("");
  const [show, setShow] = useState(false);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [forgot, setForgot] = useState(false);
  const [sure, setSure] = useState("");
  const submit = async (e) => {
    e.preventDefault();
    setErr("");
    if (making) {
      if (pass.length < 8) return setErr("Use at least 8 characters. A short sentence is easiest to remember.");
      if (pass !== again) return setErr("Those two don't match.");
    }
    if (!pass) return;
    setBusy(true);
    const ok = await (making ? vault.create(pass) : vault.unlock(pass));
    setBusy(false);
    if (!ok) { setErr(making ? "That didn't save. Try again." : "That's not the passphrase."); return; }
    setPass(""); setAgain("");
    onDone?.();
  };
  if (forgot && !making) {
    const n = vault.privateCount;
    const restart = async (e) => {
      e.preventDefault();
      setBusy(true);
      const ok = await vault.startOver();
      setBusy(false);
      if (!ok) return setErr("That didn't work. Check your connection and try again.");
      setForgot(false); setSure(""); setErr("");
    };
    return (
      <form className="grid gap-3" onSubmit={restart}>
        <p style={{ margin: 0, fontSize: "0.875rem" }}>
          Nobody can recover a forgotten passphrase, not even this site. You can start over with a new one, but
          <strong> your {n} private note{n === 1 ? "" : "s"} will be deleted for good</strong>, because nothing can open {n === 1 ? "it" : "them"} without the old passphrase.
          Your normal notes stay as they are.
        </p>
        <p className="muted" style={{ margin: 0, fontSize: "0.8125rem" }}>If you might remember it later, don't do this yet.</p>
        <label className="lbl">Type <strong>delete</strong> to confirm
          <input className="inp" value={sure} onChange={(e) => setSure(e.target.value)} autoFocus autoComplete="off" />
        </label>
        {err && <p role="alert" style={{ margin: 0, color: "var(--bad)", fontSize: "0.875rem" }}>{err}</p>}
        <div className="flex justify-between gap-2">
          <button type="button" className="btn btn-ghost" onClick={() => { setForgot(false); setSure(""); setErr(""); }}>Back</button>
          <button className="btn btn-danger" disabled={busy || sure.trim().toLowerCase() !== "delete"}>{busy ? "Deleting…" : `Delete ${n} and start over`}</button>
        </div>
      </form>
    );
  }
  return (
    <form className="grid gap-3" onSubmit={submit}>
      {making && (
        <p className="muted" style={{ margin: 0, fontSize: "0.875rem" }}>
          Private notes are scrambled on this device with your passphrase before they're saved, so not Google, not anyone with your login, and not this site can read them.
          <strong style={{ color: "var(--ink)" }}> Nobody can reset it. If you forget it, your private notes are gone for good.</strong>
        </p>
      )}
      <label className="lbl">{making ? "Make a passphrase" : "Passphrase"}
        <span className="flex gap-2">
          <input className="inp" type={show ? "text" : "password"} value={pass} onChange={(e) => setPass(e.target.value)} autoFocus={autoFocus}
            autoComplete={making ? "new-password" : "current-password"} name="private-notes-passphrase" />
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setShow(!show)} aria-label={show ? "Hide passphrase" : "Show passphrase"}>{show ? <EyeOff size={15} /> : <Eye size={15} />}</button>
        </span>
      </label>
      {making && (
        <label className="lbl">Type it again
          <input className="inp" type={show ? "text" : "password"} value={again} onChange={(e) => setAgain(e.target.value)} autoComplete="new-password" />
        </label>
      )}
      {vault.status === "loading" && <p className="muted" style={{ margin: 0 }}>Loading…</p>}
      {err && <p role="alert" style={{ margin: 0, color: "var(--bad)", fontSize: "0.875rem" }}>{err}</p>}
      <div className="flex items-center justify-end gap-2">
        {!making && vault.status === "locked" && <button type="button" className="linkish muted" style={{ marginRight: "auto", fontSize: "0.8125rem" }} onClick={() => { setForgot(true); setErr(""); }}>Forgot your passphrase?</button>}
        <button className="btn btn-primary" disabled={busy || vault.status === "loading"}><Lock size={14} /> {busy ? (making ? "Setting up…" : "Unlocking…") : making ? "Turn on private notes" : "Unlock"}</button>
      </div>
    </form>
  );
}

export function VaultPrompt({ vault, onClose, onDone }) {
  return (
    <Modal title={vault.status === "none" ? "Private notes" : "Unlock private notes"} onClose={onClose} width={460}>
      <PassForm vault={vault} onDone={() => { onClose(); onDone?.(); }} />
    </Modal>
  );
}

/** Shown where a private note would be while it's locked. */
export function LockedNote({ vault, note }) {
  return (
    <div className="locked-note">
      <Lock size={22} aria-hidden="true" />
      <h2 className="h2" style={{ margin: 0 }}>This note is private</h2>
      {note?.unreadable
        ? <p className="muted" style={{ margin: 0 }}>It was locked with a different passphrase, so it can't be opened here.</p>
        : <div style={{ width: "min(100%, 22rem)", textAlign: "left" }}><PassForm vault={vault} /></div>}
    </div>
  );
}
