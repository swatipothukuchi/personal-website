import { useEffect, useState } from "react";
import { onAuthStateChanged } from "firebase/auth";
import { addDoc, collection, doc, onSnapshot, query, serverTimestamp, updateDoc, where, writeBatch } from "firebase/firestore";
import { labAuth, labDb, LAB_LINKED } from "../firebase";

function useSnap(make, deps, onErr) {
  const [data, setData] = useState(null);
  useEffect(() => {
    const ref = make();
    if (!ref) { setData(null); return; }
    return onSnapshot(ref,
      (s) => setData(s.docs ? s.docs.map((d) => ({ id: d.id, ...d.data({ serverTimestamps: "estimate" }) })) : (s.exists() ? { id: s.id, ...s.data() } : null)),
      (e) => { console.error(e); onErr?.(e); setData(null); });
  }, deps); // eslint-disable-line react-hooks/exhaustive-deps
  return data;
}

/**
 * Live view of Lab Bench, signed in with your lab account.
 * The only thing it writes is ticking your own work items done (or reopening them), the same way
 * Lab Bench's "My space" does, so a tick here shows up there and the other way round.
 */
export function useLab() {
  const [user, setUser] = useState(LAB_LINKED ? undefined : null);
  const [denied, setDenied] = useState(false);
  useEffect(() => (labAuth ? onAuthStateChanged(labAuth, (u) => { setUser(u); setDenied(false); }) : undefined), []);
  const uid = user?.uid;
  const onErr = (e) => e?.code === "permission-denied" && setDenied(true);

  const profile = useSnap(() => uid && doc(labDb, "users", uid), [uid], onErr);
  const tasks = useSnap(() => uid && collection(labDb, "tasks"), [uid], onErr);
  const projects = useSnap(() => uid && collection(labDb, "projects"), [uid], onErr);
  const orders = useSnap(() => uid && query(collection(labDb, "orders"), where("requesterId", "==", uid)), [uid], onErr);
  const timeoff = useSnap(() => uid && collection(labDb, "timeoff"), [uid], onErr);
  const experiments = useSnap(() => uid && collection(labDb, "experiments"), [uid], onErr);
  const mytodos = useSnap(() => uid && query(collection(labDb, "mytodos"), where("uid", "==", uid)), [uid], onErr);
  const cells = useSnap(() => uid && collection(labDb, "cells"), [uid], onErr);

  return {
    linked: LAB_LINKED, user, uid, denied, profile,
    tasks: tasks || [], projects: projects || [], orders: orders || [],
    experiments: experiments || [], mytodos: mytodos || [], cells: cells || [],
    myTimeoff: (timeoff || []).filter((t) => t.personId === uid),
    allTimeoff: timeoff,
    ready: !!(uid && tasks && projects),
  };
}

/* ---------- your work list, same as Lab Bench's "My space → My to-do" ---------- */

const pad = (n) => String(n).padStart(2, "0");
const isoToday = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const nowHHMM = () => { const d = new Date(); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };

/** Same entry Lab Bench writes to its activity log when you tick something there. */
function logActivity(me, text) {
  addDoc(collection(labDb, "activity"), { by: me.id, byName: me.name, text, at: serverTimestamp() })
    .catch((e) => console.warn("Activity log entry failed", e));
}

function tickTask(t, me) {
  return updateDoc(doc(labDb, "tasks", t.id), t.done
    ? { done: false, doneAt: null, doneOn: null, doneBy: null, doneById: null }
    : { done: true, doneAt: serverTimestamp(), doneOn: isoToday(), doneTime: nowHHMM(), doneBy: me.name, doneById: me.id })
    .then(() => logActivity(me, `${t.done ? "Reopened" : "Finished"} lab task "${t.title}"`));
}

/** Ticking the last step marks the experiment Done and ticks its project subtask, like Lab Bench does. */
async function tickExpStep(e, stepId, projects, me) {
  const st = (e.steps || []).find((s) => s.id === stepId);
  if (!st) return;
  const steps = e.steps.map((s) => (s.id === stepId ? { ...s, done: !s.done, doneOn: !s.done ? isoToday() : null, doneTime: !s.done ? nowHHMM() : null, doneBy: !s.done ? me.name : null, doneById: !s.done ? me.id : null } : s));
  const allDone = steps.length > 0 && steps.every((s) => s.done);
  const p = e.projectId && projects.find((x) => x.id === e.projectId);
  const todo = p && (p.todos || []).find((t) => t.id === e.todoId);
  const flipTodo = todo && !!todo.done !== allDone && (allDone || e.status === "Done");
  const b = writeBatch(labDb);
  b.update(doc(labDb, "experiments", e.id), { steps, status: allDone ? "Done" : "Active", updatedAt: serverTimestamp(), updatedBy: me.name });
  if (flipTodo) {
    b.update(doc(labDb, "projects", p.id), {
      todos: p.todos.map((t) => (t.id === todo.id ? { ...t, done: allDone, doneOn: allDone ? isoToday() : null, doneBy: allDone ? me.name : null } : t)),
      updatedAt: serverTimestamp(),
    });
  }
  await b.commit();
  logActivity(me, `${st.done ? "Reopened" : "Finished"} "${st.text}" in experiment "${e.name}"`);
}

/** Your private Lab Bench to-dos stay out of the shared activity log, as in Lab Bench. */
function tickMine(t) {
  return updateDoc(doc(labDb, "mytodos", t.id), t.done ? { done: false, doneOn: null, doneTime: null } : { done: true, doneOn: isoToday(), doneTime: nowHHMM() });
}

/* Incubator squares: same steps and history Lab Bench's cell culture page uses. */
const CELL_STEP = { passage: "Passage", media: "Change media", expand: "Expand", infect: "Infect", transfect: "Transfect", freeze: "Freeze", bleach: "Bleach" };
const hid = () => Math.random().toString(36).slice(2, 9);

/** Done: file the step away so the square is free, like ticking it in Lab Bench. Freezes stay flagged so Lab Bench asks where the vials went. */
function tickCellDone(c, me) {
  const history = Array.isArray(c.history) ? c.history : [];
  const froze = (c.next || []).includes("freeze");
  const bleach = (c.next || []).includes("bleach");
  const entry = { id: hid(), steps: c.next, date: c.nextDate, time: c.nextTime || "", doneOn: isoToday(), doneTime: nowHHMM(), doneBy: me.name, doneById: me.id, ...(froze ? { vialsLogged: false } : {}) };
  const title = `${(c.next || []).map((n) => CELL_STEP[n]).filter(Boolean).join(" + ")} ${c.name}`;
  return updateDoc(doc(labDb, "cells", c.id), {
    next: [], nextDate: "", nextTime: "", history: [entry, ...history].slice(0, 30),
    ...(bleach ? { bleachedOn: isoToday(), bleachedBy: me.name } : {}), updatedAt: serverTimestamp(), updatedBy: me.name,
  }).then(() => logActivity(me, bleach ? `Bleached ${c.name} (${c.container || "incubator"})` : `${title} (${c.container || "incubator"}): done`));
}

/** Undo: put the step back on the square, unless something else is planned there now. */
function tickCellUndo(c, h, me) {
  const history = Array.isArray(c.history) ? c.history : [];
  const free = !(Array.isArray(c.next) && c.next.length);
  const unbleach = (h.steps || []).includes("bleach") && c.bleachedOn;
  if (!free) return Promise.reject(Object.assign(new Error("square busy"), { code: "square-busy" }));
  return updateDoc(doc(labDb, "cells", c.id), {
    history: history.filter((x) => x.id !== h.id), ...(unbleach ? { bleachedOn: "", bleachedBy: "" } : {}),
    next: h.steps || [], nextDate: h.date || "", nextTime: h.time || "", updatedAt: serverTimestamp(), updatedBy: me.name,
  }).then(() => logActivity(me, `Undid "${(h.steps || []).map((n) => CELL_STEP[n]).join(" + ")} ${c.name}"`));
}

function cellItems(cells, me) {
  const out = [];
  cells.filter((c) => c.addedById === me.id).forEach((c) => {
    const where = [Number(c.qty) > 1 ? `${c.qty} × ${c.container}` : c.container].filter(Boolean).join(" · ");
    const name = (steps) => `${steps.map((n) => CELL_STEP[n]).join(" + ")} ${c.name}`;
    const steps = (Array.isArray(c.next) ? c.next : []).filter((n) => CELL_STEP[n]);
    // The key is the square, the day and the steps, so a step ticked off keeps the same key once it's in the history.
    if (steps.length && !c.bleachedOn && c.nextDate) out.push({
      key: `cells:${c.id}:${c.nextDate}:${steps.join("+")}`, text: name(steps), date: c.nextDate, time: c.nextTime || "", done: false, doneOn: "",
      from: `Cell culture${where ? ` · ${where}` : ""}`, page: "cells", tick: () => tickCellDone(c, me),
    });
    (Array.isArray(c.history) ? c.history : []).forEach((h) => {
      const done = (h.steps || []).filter((n) => CELL_STEP[n]);
      const date = h.date || h.doneOn;
      if (done.length && date) out.push({
        key: `cells:${c.id}:${date}:${done.join("+")}`, text: name(done), date, time: h.time || "", done: true, doneOn: h.doneOn || date,
        from: `Cell culture${where ? ` · ${where}` : ""}`, page: "cells", tick: () => tickCellUndo(c, h, me),
      });
    });
  });
  return out;
}

/**
 * Everything on you in Lab Bench: lab tasks and experiment steps that are yours, next steps on
 * incubator squares you added, and your own Lab Bench to-dos. Each item has tick(), which writes the change to Lab Bench.
 */
export function labWorkItems(lab) {
  if (!lab?.ready) return [];
  const me = { id: lab.uid, name: lab.profile?.name || lab.user?.displayName || lab.user?.email || "" };
  return [
    // Lab tasks assigned to you, and ones you added without giving to anyone.
    ...lab.tasks.filter((t) => t.assigneeId === me.id || (!t.assigneeId && t.addedById === me.id)).map((t) => ({
      key: `task:${t.id}`, text: t.title, date: t.due || "", time: t.dueTime || "", done: !!t.done, doneOn: t.doneOn || "",
      urgent: t.priority === "Urgent", from: `Lab task${t.assignedBy && t.assignedBy !== me.name ? ` from ${t.assignedBy}` : ""}`, page: "tasks",
      tick: () => tickTask(t, me),
    })),
    // Experiment steps assigned to you, and unassigned steps in experiments you made.
    ...lab.experiments.flatMap((e) => (e.steps || []).filter((s) => s.assigneeId === me.id || (!s.assigneeId && e.createdById === me.id)).map((s) => ({
      key: `exp:${e.id}:${s.id}`, text: s.text, date: s.due || "", time: s.time || "", done: !!s.done, doneOn: s.doneOn || "", notes: s.notes,
      from: e.name, page: "experiments", tick: () => tickExpStep(e, s.id, lab.projects, me),
    }))),
    ...lab.mytodos.map((t) => ({
      key: `mine:${t.id}`, text: t.text, date: t.date || "", time: t.time || "", done: !!t.done, doneOn: t.doneOn || "",
      from: "My Lab Bench list", page: "me", tick: () => tickMine(t),
    })),
    ...cellItems(lab.cells, me),
  ];
}
