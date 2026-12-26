import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { collection, doc, onSnapshot, addDoc, updateDoc, deleteDoc, setDoc, writeBatch } from "firebase/firestore";
import { db } from "../firebase";

/**
 * One place that saves everything. With a signed-in Firebase account, data lives in
 * Firestore under users/<uid>/<collection>. Without one, it lives in this browser's localStorage.
 * Pages use the same calls either way.
 */
export const COLLECTIONS = ["food", "recipes", "meals", "chores", "programs", "accounts", "contributions", "goals", "events", "worktodos", "days", "thoughts", "spending", "moneytodos", "notes", "tasks"];
export const METAS = ["home", "finance", "gradschool", "look", "budget", "space", "vault", "games", "watch", "links"];

const Ctx = createContext(null);
export function StoreProvider({ uid, notify, children }) {
  const value = useMemo(() => ({ uid, notify }), [uid, notify]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

const PREFIX = "home:";
const subs = new Map();
const readLocal = (key, fallback) => {
  try { return JSON.parse(localStorage.getItem(PREFIX + key)) ?? fallback; } catch { return fallback; }
};
const writeLocal = (key, val) => {
  localStorage.setItem(PREFIX + key, JSON.stringify(val));
  (subs.get(key) || []).forEach((f) => f(val));
};
const subLocal = (key, f) => {
  if (!subs.has(key)) subs.set(key, new Set());
  subs.get(key).add(f);
  return () => subs.get(key).delete(f);
};
const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
/** Firestore refuses undefined values. */
const clean = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined));

function useRunner() {
  const { notify } = useContext(Ctx);
  return useCallback(async (fn, ok) => {
    try {
      const r = await fn();
      if (ok) notify(ok);
      return r ?? true;
    } catch (e) {
      console.error(e);
      notify(e?.code === "unavailable" ? "No connection. Check your internet and try again." : "That didn't save. Try again.", "bad");
      return false;
    }
  }, [notify]);
}

/** [rows, { add, update, remove }, loaded] for one collection. */
export function useCol(name) {
  const { uid, notify } = useContext(Ctx);
  const cloud = !!(db && uid);
  const run = useRunner();
  const [items, setItems] = useState(() => (cloud ? [] : readLocal(name, [])));
  const [loaded, setLoaded] = useState(!cloud);

  useEffect(() => {
    if (!cloud) { setItems(readLocal(name, [])); setLoaded(true); return subLocal(name, setItems); }
    return onSnapshot(
      collection(db, "users", uid, name),
      (s) => { setItems(s.docs.map((d) => ({ id: d.id, ...d.data() }))); setLoaded(true); },
      (e) => { console.error(e); notify("Some of your data couldn't be loaded. Check your connection and reload.", "bad"); setLoaded(true); }
    );
  }, [cloud, uid, name, notify]);

  const api = useMemo(() => ({
    add: (data, ok) => run(async () => {
      const row = clean({ ...data, createdAt: Date.now() });
      if (cloud) return (await addDoc(collection(db, "users", uid, name), row)).id;
      const id = newId();
      writeLocal(name, [...readLocal(name, []), { id, ...row }]);
      return id;
    }, ok),
    update: (id, patch, ok) => run(async () => {
      const p = clean(patch);
      if (cloud) return updateDoc(doc(db, "users", uid, name, id), p);
      writeLocal(name, readLocal(name, []).map((x) => (x.id === id ? { ...x, ...p } : x)));
    }, ok),
    /** Write a row under a fixed id: safe to repeat from two devices, it never makes a duplicate. */
    set: (id, data, ok) => run(async () => {
      const row = clean({ ...data, createdAt: Date.now() });
      if (cloud) { await setDoc(doc(db, "users", uid, name, id), row); return id; }
      writeLocal(name, [...readLocal(name, []).filter((x) => x.id !== id), { id, ...row }]);
      return id;
    }, ok),
    remove: (id, ok) => run(async () => {
      if (cloud) return deleteDoc(doc(db, "users", uid, name, id));
      writeLocal(name, readLocal(name, []).filter((x) => x.id !== id));
    }, ok),
  }), [cloud, uid, name, run]);

  return [items, api, loaded];
}

/** [settings object, save(patch)] for a single settings document. */
export function useMeta(name, defaults) {
  const { uid } = useContext(Ctx);
  const cloud = !!(db && uid);
  const run = useRunner();
  const key = `meta:${name}`;
  const [data, setData] = useState(() => (cloud ? {} : readLocal(key, {})));
  const [loaded, setLoaded] = useState(!cloud);
  useEffect(() => {
    if (!cloud) { setData(readLocal(key, {})); setLoaded(true); return subLocal(key, setData); }
    setLoaded(false);
    return onSnapshot(doc(db, "users", uid, "meta", name), (s) => { setData(s.data() || {}); setLoaded(true); }, (e) => console.error(e));
  }, [cloud, uid, name, key]);
  const save = useCallback((patch, ok) => run(async () => {
    const p = clean(patch);
    if (cloud) {
      // updateDoc replaces each field whole, so removing a key from a map (like a paycheck override) sticks.
      // setDoc with merge would deep-merge maps and quietly keep the removed key.
      const ref = doc(db, "users", uid, "meta", name);
      try { return await updateDoc(ref, p); } catch (e) { if (e?.code !== "not-found") throw e; }
      return setDoc(ref, p, { merge: true });
    }
    writeLocal(key, { ...readLocal(key, {}), ...p });
  }, ok), [cloud, uid, name, key, run]);
  const merged = useMemo(() => ({ ...defaults, ...data }), [defaults, data]);
  return [merged, save, loaded];
}

/** Write a whole backup (from Settings → Download a backup) into the current store. */
export function useImporter() {
  const { uid } = useContext(Ctx);
  const cloud = !!(db && uid);
  const run = useRunner();
  return useCallback((backup) => run(async () => {
    if (!cloud) {
      COLLECTIONS.forEach((c) => Array.isArray(backup[c]) && writeLocal(c, backup[c]));
      METAS.forEach((m) => backup.meta?.[m] && writeLocal(`meta:${m}`, backup.meta[m]));
      return;
    }
    const writes = [];
    COLLECTIONS.forEach((c) => (backup[c] || []).forEach(({ id, ...row }) => writes.push([doc(db, "users", uid, c, id || newId()), clean(row)])));
    METAS.forEach((m) => backup.meta?.[m] && writes.push([doc(db, "users", uid, "meta", m), clean(backup.meta[m])]));
    for (let i = 0; i < writes.length; i += 400) {
      const b = writeBatch(db);
      writes.slice(i, i + 400).forEach(([ref, row]) => b.set(ref, row));
      await b.commit();
    }
  }, "Backup restored."), [cloud, uid, run]);
}
