// Interviews on this site show up in Lab Bench's Time off as "Potential (interviews)", for the
// days you might be away. Whenever you add, move or delete an interview here (a Calendar event
// of kind Interview, or an interview date on Grad school), Lab Bench is brought in line while
// the site is open and signed in to your lab account. Only the dates go over: no school names,
// so the lab sees "Potential (interviews)", not where.
import { useEffect, useRef } from "react";
import { deleteDoc, doc, serverTimestamp, setDoc } from "firebase/firestore";
import { labDb } from "../firebase";
import { ISO } from "./util";

export const POTENTIAL = "Potential (interviews)";
const SOURCE = "personal-calendar";

/** -> [{ key, start, end }] for every interview with a date. */
export function interviewDays({ events = [], programs = [] }) {
  const out = [];
  events.filter((e) => e.kind === "Interview" && ISO.test(e.start || "")).forEach((e) =>
    out.push({ key: `ev-${e.id}`, start: e.start, end: ISO.test(e.end || "") && e.end >= e.start ? e.end : e.start }));
  programs.filter((p) => ISO.test(p.interviewDate || "")).forEach((p) =>
    out.push({ key: `gs-${p.id}`, start: p.interviewDate, end: p.interviewDate }));
  return out;
}

/** What to write and delete so Lab Bench matches: -> { put: [{ id, data }], drop: [id] }. */
export function planSync(wanted, existing, uid, name) {
  const mine = existing.filter((t) => t.personId === uid && t.source === SOURCE);
  const have = new Map(mine.map((t) => [t.id, t]));
  const put = [], keep = new Set();
  wanted.forEach((w) => {
    const id = `iv-${uid}-${w.key}`.replace(/[^\w-]/g, "_");
    keep.add(id);
    const old = have.get(id);
    if (old && old.start === w.start && old.end === w.end && old.type === POTENTIAL && old.personName === name) return;
    put.push({ id, fresh: !old, data: { personId: uid, personName: name, type: POTENTIAL, start: w.start, end: w.end, notes: "",
      source: SOURCE, sourceKey: w.key, addedBy: name, addedById: uid } });
  });
  return { put, drop: mine.filter((t) => !keep.has(t.id)).map((t) => t.id) };
}

export function useInterviewSync(rows, lab) {
  const last = useRef("");
  const timeoff = lab.allTimeoff; // null until Lab Bench's list has loaded
  const name = lab.profile?.name || lab.user?.displayName || "";
  useEffect(() => {
    if (!labDb || !lab.uid || !timeoff || !name) return;
    const { put, drop } = planSync(interviewDays(rows), timeoff, lab.uid, name);
    const sig = JSON.stringify([put, drop]);
    if ((!put.length && !drop.length) || sig === last.current) return;
    last.current = sig;
    Promise.all([
      ...put.map((p) => setDoc(doc(labDb, "timeoff", p.id), { ...p.data, ...(p.fresh ? { createdAt: serverTimestamp() } : { updatedAt: serverTimestamp() }) })),
      ...drop.map((id) => deleteDoc(doc(labDb, "timeoff", id))),
    ]).catch((e) => { console.warn("Couldn't sync interviews to Lab Bench time off", e); last.current = ""; });
  }, [rows.events, rows.programs, timeoff, lab.uid, name]); // eslint-disable-line react-hooks/exhaustive-deps
}
