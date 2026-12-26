import { useEffect } from "react";
import { num, todayISO } from "./util";

/**
 * The monthly budget, as money in and out of your account: paychecks count once they've landed,
 * then rent, bills and subscriptions, what you log as you spend, and money you move to investments
 * (the automatic Roth transfer, extra contributions). What's left is what you kept that month.
 */
export const SPEND_CATS = ["Groceries", "Eating out", "Shopping", "Transport", "Health", "Fun", "Gifts", "Other"];
export const SAVE_ACCOUNTS = ["Roth IRA", "Brokerage", "Savings / HYSA", "Other"];

// Starting rows to fill in on the Finances tab.
const BILLS = [
  { id: "rent", name: "Rent", amount: 0, kind: "bill" },
  { id: "utilities", name: "Utilities", amount: 0, kind: "bill" },
];
// Moved to investments on their own each month, e.g. { id: "roth", account: "Roth IRA", amount: 300, day: 1, from: "2027-01" }.
const AUTO = [];

export const BUDGET_DEFAULTS = {
  v: 2,
  pay: 0, // take-home per paycheck
  payEvery: 14, // days between paychecks
  payday: "", // any one payday
  start: "", // first month you tracked (blank: this month)
  opening: 0, // what was in your account at the start of that month, before any spending
  invested: 0, // investments together, as of investedAt
  investedAt: 0, // when that was true; contributions logged after this add to it
  bills: BILLS,
  auto: AUTO,
  caps: {}, // monthly spending limits by category, e.g. { Groceries: 300 }
  cart: [], // things you're thinking of buying: { id, name, price, cat }
  pending: [], // things you ticked off as bought and haven't logged a price for: { id, name, cat }
  paid: {}, // a paycheck that came in different from usual: { "2027-01-15": 1350 }
};

export const INVEST_ACCOUNTS = ["Roth IRA", "Brokerage"];
/** Brokerage + Roth: the amount you set, plus every contribution to them logged since. */
export function investedNow(b, contribs) {
  const since = Number(b.investedAt) || 0;
  const added = contribs.filter((c) => INVEST_ACCOUNTS.includes(c.kind) && (Number(c.createdAt) || Date.parse(`${c.date}T12:00:00`) || 0) > since)
    .reduce((t, c) => t + num(c.amount), 0);
  return { total: num(b.invested) + added, added, since };
}

export const monthOf = (iso) => (iso || "").slice(0, 7);
export const monthName = (ym, long = false) =>
  new Date(`${ym}-01T00:00:00`).toLocaleDateString(undefined, { month: long ? "long" : "short", year: "numeric" });
export const shiftMonth = (ym, n) => {
  const [y, m] = ym.split("-").map(Number);
  const d = new Date(y, m - 1 + n, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
};
const pad = (n) => String(n).padStart(2, "0");
/** Same day next month (or the month's last day, for the 31st). */
export const addMonth = (iso) => {
  const [y, m, d] = iso.split("-").map(Number);
  const last = new Date(y, m + 1, 0).getDate();
  const t = new Date(y, m, Math.min(d, last));
  return `${t.getFullYear()}-${pad(t.getMonth() + 1)}-${pad(t.getDate())}`;
};
/** A day of the month, pulled back to the month's last day if it doesn't have one (the 31st in April). */
const dayIn = (ym, day) => { const [y, m] = ym.split("-").map(Number); return `${ym}-${pad(Math.min(Number(day) || 1, new Date(y, m, 0).getDate()))}`; };

const DAY = 864e5;
const at = (iso) => new Date(`${iso}T12:00:00`).getTime();
const isoAt = (t) => { const d = new Date(t); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };

/** Paydays that fall in a month, worked out from one known payday. Null if no payday is set. */
export function paydaysIn(b, ym) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(b.payday || "")) return null;
  const every = Math.max(1, Number(b.payEvery) || 14) * DAY;
  const start = at(`${ym}-01`);
  const end = at(`${shiftMonth(ym, 1)}-01`);
  let t = at(b.payday) + Math.ceil((start - at(b.payday)) / every) * every;
  const out = [];
  for (; t < end; t += every) out.push(isoAt(t));
  return out;
}

/** What one paycheck was: what you entered for that day, or your usual take-home. */
export const paycheck = (b, day) => {
  const v = b.paid?.[day];
  return v != null && v !== "" ? num(v) : num(b.pay);
};

/**
 * One month of your account. Paychecks count once their day comes.
 * kept: what's left so far (paid in minus everything out). left: what you'll have at the end of the month,
 * once the rest of this month's paychecks land, if you don't spend anything else.
 */
export function monthSummary(b, spending, contribs, ym, today = todayISO()) {
  const days = paydaysIn(b, ym);
  const pay = num(b.pay);
  const amt = (d) => paycheck(b, d);
  const income = days ? days.reduce((t, d) => t + amt(d), 0) : (pay * 365) / (Number(b.payEvery) || 14) / 12;
  const landed = days ? days.filter((d) => d <= today) : null;
  const received = days ? landed.reduce((t, d) => t + amt(d), 0) : ym <= monthOf(today) ? income : 0;
  const bills = (b.bills || []).reduce((s, x) => s + num(x.amount), 0);
  const mine = spending.filter((x) => monthOf(x.date) === ym);
  const spent = mine.reduce((s, x) => s + num(x.amount), 0);
  const byCat = {};
  mine.forEach((x) => { byCat[x.category || "Other"] = (byCat[x.category || "Other"] || 0) + num(x.amount); });
  const invested = contribs.filter((c) => monthOf(c.date) === ym).reduce((s, c) => s + num(c.amount), 0);
  const out = bills + spent + invested;
  return {
    ym, income, received, paydays: days, landed, upcoming: days ? days.filter((d) => d > today) : [], approx: !days,
    bills, spent, byCat, invested, kept: received - out, left: income - out,
  };
}

/** Months to show in the history: from the month you started tracking up to now, at most 12. */
export function historyMonths(b, today = todayISO()) {
  const now = monthOf(today);
  const first = b.start || now;
  const out = [];
  for (let ym = now; ym >= first && out.length < 12; ym = shiftMonth(ym, -1)) out.push(ym);
  return out;
}

/** Automatic contributions that should be logged by now and aren't yet. */
export function autoDue(b, contribs, today = todayISO()) {
  const out = [];
  (b.auto || []).forEach((a) => {
    if (!(num(a.amount) > 0) || !a.from) return;
    for (let ym = a.from; ym <= monthOf(today); ym = shiftMonth(ym, 1)) {
      const date = dayIn(ym, a.day);
      const key = `${a.id}:${ym}`;
      if (date <= today && !contribs.some((c) => c.auto === key)) {
        out.push({ date, amount: num(a.amount), kind: a.account || "Roth IRA", taxYear: ym.slice(0, 4), notes: "Automatic", auto: key });
      }
    }
  });
  return out;
}

const started = new Set(); // guards against adding the same thing twice while a save is on its way
/**
 * Keeps the budget up to date wherever you are on the site: logs automatic contributions when their day comes.
 */
export function useBudgetUpkeep(s) {
  const [b, saveBudget, bReady] = s.budget;
  const [spending, spendApi, sReady] = s.spending;
  const [contribs, contribApi, cReady] = s.contributions;
  const ready = bReady && sReady && cReady;
  const due = ready ? autoDue(b, contribs).filter((x) => !started.has(x.auto)) : [];
  const sig = due.map((x) => x.auto).join("|");
  useEffect(() => {
    due.forEach((x) => { started.add(x.auto); contribApi.set(`auto-${x.auto.replace(/[^\w-]/g, "-")}`, x); });
  }, [sig]); // eslint-disable-line react-hooks/exhaustive-deps
  // Same for automatic contributions logged twice for one month.
  const autoExtra = ready ? contribs.filter((c, i) => c.auto && contribs.findIndex((d) => d.auto === c.auto) !== i) : [];
  const autoSig = autoExtra.map((x) => x.id).join("|");
  useEffect(() => {
    autoExtra.forEach((x) => { if (!started.has("rm:" + x.id)) { started.add("rm:" + x.id); contribApi.remove(x.id); } });
  }, [autoSig]); // eslint-disable-line react-hooks/exhaustive-deps
}

/** Ticked something off as bought: keep it until you say what it cost. */
export function addPending(budget, saveBudget, names, cat = "Groceries") {
  const list = (Array.isArray(names) ? names : [names]).filter(Boolean);
  if (!list.length) return;
  const have = budget.pending || [];
  saveBudget({ pending: [...have, ...list.map((name) => ({ id: Math.random().toString(36).slice(2, 9), name, cat }))] });
}
export const BUY_WORDS = /^\s*(buy|bought|get|order|pick up|purchase)\b/i;

/** Tick an invest reminder: logs the contribution (if it has an amount), and moves a monthly one to next month. */
export async function tickReminder(r, { remApi, contribApi, contribs, notify }, day = todayISO()) {
  const today = todayISO();
  const doneOn = r.repeat === "monthly" ? r.lastDone : r.doneOn;
  if (!reminderDone(r, day)) {
    if (num(r.amount) > 0) await contribApi.add({ date: today, amount: num(r.amount), kind: r.account || "Roth IRA", taxYear: today.slice(0, 4), notes: r.text, fromReminder: r.id });
    await remApi.update(r.id, r.repeat === "monthly" ? { prevDue: r.due, due: addMonth(r.due || today), lastDone: today } : { done: true, doneOn: today });
    notify?.(num(r.amount) > 0 ? `Logged ${r.account || "Roth IRA"}: $${num(r.amount).toLocaleString()}.` : `Done: ${r.text}`);
  } else {
    await Promise.all(contribs.filter((c) => c.fromReminder === r.id && c.date === doneOn).map((c) => contribApi.remove(c.id)));
    await remApi.update(r.id, r.repeat === "monthly" ? { due: r.prevDue || r.due, prevDue: "", lastDone: "" } : { done: false, doneOn: "" });
    notify?.(`Reopened: ${r.text}`);
  }
}
export const reminderDone = (r, day) => (r.repeat === "monthly" ? !!r.lastDone && r.lastDone >= day : !!r.done);
