import { addDays, todayISO, ISO } from "./util";
import { nextDue, choreEvery } from "./calendar";
import { labWorkItems } from "./lab";
import { addPending, tickReminder, reminderDone } from "./budget";

/**
 * Everything elsewhere on the site (and in Lab Bench) that has a date and can be ticked off.
 * Each source: { key, text, tag, tone, date, isDone(day), tick(day) }.
 * Day lists keep only the key, so ticking a linked item ticks the real thing, wherever it lives.
 */
export function daySources({ s, lab, notify }) {
  const [worktodos, workApi] = s.worktodos;
  const [chores, choreApi] = s.chores;
  const [food, foodApi] = s.food;
  const [home, saveHome] = s.home;
  const [budget, saveBudget] = s.budget;
  const [reminders, remApi] = s.moneytodos;
  const [contribs, contribApi] = s.contributions;
  const [programs, progApi] = s.programs;
  const [events, eventApi] = s.events;
  const [tasks, taskApi] = s.tasks || [[], null];
  const today = todayISO();
  const out = [];

  labWorkItems(lab).forEach((it) => out.push({
    key: `lab:${it.key}`, text: it.text, tag: "Lab Bench", tone: "lab", date: it.date, time: it.time, sub: it.from,
    isDone: () => it.done,
    tick: async () => {
      try { await it.tick(); notify?.(it.done ? `Reopened "${it.text}" in Lab Bench.` : `Done in Lab Bench: ${it.text}`); }
      catch (e) { console.error(e); notify?.(e?.code === "square-busy" ? "That square already has a next step planned. Change it in Lab Bench." : "Couldn't save to Lab Bench. Check your connection.", "bad"); }
    },
  }));

  // Tasks from Overview, and their steps that have a date.
  tasks.forEach((t) => {
    out.push({
      key: `task:${t.id}`, text: t.title, tag: "task", tone: "accent", date: t.due || "",
      isDone: () => !!t.done,
      tick: () => taskApi.update(t.id, { done: !t.done, doneOn: t.done ? "" : today }),
    });
    (t.steps || []).forEach((x) => out.push({
      key: `step:${t.id}:${x.id}`, text: `${x.text} (${t.title})`, tag: "task", tone: "accent", date: x.due || "",
      isDone: () => !!x.done,
      tick: () => taskApi.update(t.id, { steps: (t.steps || []).map((y) => (y.id === x.id ? { ...y, done: !y.done, doneOn: y.done ? "" : today } : y)) }),
    }));
  });

  worktodos.forEach((t) => out.push({
    key: `work:${t.id}`, text: t.text, tag: "work", tone: "accent", date: t.due || "",
    isDone: () => !!t.done,
    tick: () => workApi.update(t.id, { done: !t.done, doneOn: t.done ? "" : today }),
  }));

  chores.forEach((c) => {
    const q = Number(c.quarters) || 0;
    const history = c.history || [];
    out.push({
      key: `chore:${c.id}`, text: c.name, tag: "chore", tone: "accent", date: nextDue(c),
      // Done for a day once you've done it on or after that day (or today, for days still ahead).
      isDone: (day) => (c.lastDone || "") >= (day < today ? day : today),
      tick: async (day) => {
        const doneNow = (c.lastDone || "") >= (day < today ? day : today);
        if (!doneNow) {
          await choreApi.update(c.id, { lastDone: today, history: [today, ...history].slice(0, 30) }, `${c.name} done. Next: ${addDays(today, choreEvery(c))}`);
          if (q) saveHome({ quarters: Math.max(0, (Number(home.quarters) || 0) - q), quarterLog: [{ on: today, delta: -q, why: c.name }, ...(home.quarterLog || [])].slice(0, 25) });
        } else {
          await choreApi.update(c.id, { lastDone: history[1] || "", history: history.slice(1) }, `${c.name}: marked not done.`);
          if (q) saveHome({ quarters: (Number(home.quarters) || 0) + q, quarterLog: [{ on: today, delta: q, why: `${c.name} (undone)` }, ...(home.quarterLog || [])].slice(0, 25) });
        }
      },
    });
  });

  food.filter((f) => f.buyBy && (f.status === "buy" || f.boughtOn)).forEach((f) => out.push({
    key: `buy:${f.id}`, text: `Buy ${f.name}`, tag: "groceries", tone: "accent", date: f.buyBy,
    isDone: () => f.status !== "buy",
    tick: async () => {
      if (f.status !== "buy") return foodApi.update(f.id, { status: "buy", boughtOn: "" }, `${f.name} is back on the shopping list.`);
      if (await foodApi.update(f.id, { status: "have", where: f.where || "Fridge", boughtOn: today }, `${f.name} → kitchen`)) addPending(budget, saveBudget, f.name, "Groceries");
    },
  }));

  // Reminders to invest, from the Finances tab. Ticking one with an amount logs the contribution.
  reminders.forEach((r) => out.push({
    key: `money:${r.id}`, text: r.amount ? `${r.text} ($${Number(r.amount).toLocaleString()} to ${r.account || "Roth IRA"})` : r.text, tag: "money", tone: "good", date: r.due || "",
    isDone: (day) => reminderDone(r, day),
    tick: (day) => tickReminder(r, { remApi, contribApi, contribs, notify }, day),
  }));

  // Steps on each grad school program's checklist. Ones with a "by" date go on that day;
  // ones without a date sit on today's list until they're done.
  programs.forEach((p) => (p.todos || []).forEach((t) => out.push({
    key: `grad:${p.id}:${t.id}`, text: t.text, tag: `grad school · ${p.school || "program"}`, tone: "accent", date: t.due || (t.done ? "" : today),
    isDone: () => !!t.done,
    tick: () => progApi.update(p.id, { todos: (p.todos || []).map((x) => (x.id === t.id ? { ...x, done: !x.done, doneOn: !x.done ? today : null } : x)) }),
  })));

  // Interviews (from Grad school and from the calendar) and Grad school events, on their day.
  const timeText = (t) => (t ? ` · ${t}` : "");
  programs.filter((p) => ISO.test(p.interviewDate || "")).forEach((p) => out.push({
    key: `iv:${p.id}`, text: `Interview: ${p.school || "program"}${p.program ? ` (${p.program})` : ""}${timeText(p.interviewTime)}`, tag: "interview", tone: "accent", date: p.interviewDate,
    isDone: () => !!p.interviewDone,
    tick: () => progApi.update(p.id, { interviewDone: !p.interviewDone }),
  }));
  events.filter((e) => ["Interview", "Grad school"].includes(e.kind) && ISO.test(e.start || "")).forEach((e) => out.push({
    key: `ev:${e.id}`, text: `${e.title || e.kind}${timeText(e.time)}`, tag: e.kind === "Interview" ? "interview" : "grad school", tone: "accent", date: e.start,
    isDone: () => !!e.done,
    tick: () => eventApi.update(e.id, { done: !e.done }),
  }));

  const byKey = new Map(out.map((x) => [x.key, x]));
  return {
    all: out,
    get: (key) => byKey.get(key),
    /** What belongs on this day's list: due that day, plus anything overdue when it's today. */
    dueOn: (day) => out.filter((x) => x.date && !x.isDone(day) && (x.date === day || (day === today && x.date < today))),
  };
}
