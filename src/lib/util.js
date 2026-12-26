export const isoOf = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
export const todayISO = () => isoOf(new Date());
export const addDays = (iso, n) => {
  const d = new Date(iso + "T00:00:00");
  d.setDate(d.getDate() + n);
  return isoOf(d);
};
export const ISO = /^\d{4}-\d{2}-\d{2}$/;
export const daysUntil = (iso) =>
  Math.round((new Date(iso + "T00:00:00") - new Date(todayISO() + "T00:00:00")) / 86400000);
export const shortDate = (iso) =>
  iso ? new Date(iso + "T00:00:00").toLocaleDateString(undefined, { month: "short", day: "numeric" }) : "—";
export const longDate = (iso) =>
  iso ? new Date(iso + "T00:00:00").toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" }) : "—";
export const money = (n, cents = true) =>
  n == null || !isFinite(n)
    ? "—"
    : (n < 0 ? "−$" : "$") + Math.abs(Number(n)).toLocaleString(undefined, { minimumFractionDigits: cents ? 2 : 0, maximumFractionDigits: cents ? 2 : 0 });
export const toMillis = (t) => (t && typeof t.toMillis === "function" ? t.toMillis() : typeof t === "number" ? t : 0);
export const tid = () => Math.random().toString(36).slice(2, 10);
export const num = (v) => { const n = parseFloat(String(v ?? "").replace(/[$,\s]/g, "")); return isFinite(n) ? n : 0; };

/** "Today", "Tomorrow", "In 3 days", "2 days ago", or a date. */
export function relDay(iso) {
  if (!iso) return "";
  const n = daysUntil(iso);
  if (n === 0) return "Today";
  if (n === 1) return "Tomorrow";
  if (n === -1) return "Yesterday";
  if (n < 0) return `${-n} days ago`;
  if (n < 7) return `In ${n} days`;
  return shortDate(iso);
}
export const dueTone = (iso, warnDays = 3) =>
  !iso ? "neutral" : daysUntil(iso) < 0 ? "bad" : daysUntil(iso) <= warnDays ? "warn" : "neutral";

/** Monday of the week containing iso. */
export function weekStart(iso) {
  const d = new Date(iso + "T00:00:00");
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return isoOf(d);
}
export const weekDays = (start) => Array.from({ length: 7 }, (_, i) => addDays(start, i));
export const byDate = (k) => (a, b) => (a[k] || "9999").localeCompare(b[k] || "9999");
