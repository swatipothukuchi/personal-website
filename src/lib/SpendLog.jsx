import { useState } from "react";
import { Receipt, X } from "lucide-react";
import { SPEND_CATS, monthSummary, monthOf } from "./budget";
import { money, num, todayISO } from "./util";

/**
 * Shows up wherever you tick something off as bought (groceries, a "buy …" to-do) until you say what it cost.
 * Logging it adds one entry to your spending, so the budget stays right.
 */
export function PendingSpend({ s, notify, style }) {
  const [budget, saveBudget] = s.budget;
  const [spending, spendApi] = s.spending;
  const pending = budget.pending || [];
  const [amount, setAmount] = useState("");
  const [cat, setCat] = useState("");
  if (!pending.length) return null;
  const category = cat || pending[0].cat || "Groceries";
  const names = pending.map((p) => p.name);
  const log = async () => {
    const n = num(amount);
    if (!(n > 0)) return;
    const ok = await spendApi.add({ date: todayISO(), amount: n, what: names.join(", "), category });
    if (!ok) return;
    await saveBudget({ pending: [] });
    const m = monthSummary(budget, [...spending, { date: todayISO(), amount: n }], s.contributions[0], monthOf(todayISO()));
    notify?.(`Logged ${money(n)} for ${category.toLowerCase()}. ${m.left >= 0 ? `${money(m.left)} left this month.` : `${money(-m.left)} over this month.`}`);
    setAmount(""); setCat("");
  };
  return (
    <section className="panel p-4 spend-due" style={style}>
      <div className="flex items-start gap-3">
        <Receipt size={18} style={{ color: "var(--warn)", flex: "none", marginTop: 2 }} aria-hidden="true" />
        <div style={{ flex: 1, minWidth: 0 }}>
          <strong>What did it cost?</strong>
          <p className="muted" style={{ margin: "2px 0 8px", fontSize: "0.875rem" }}>You bought {names.length > 6 ? `${names.slice(0, 6).join(", ")} and ${names.length - 6} more` : names.join(", ")}. Log the total so your budget stays right.</p>
          <div className="flex flex-wrap gap-2">
            <label className="money-inp"><span aria-hidden="true">$</span>
              <input className="inp" inputMode="decimal" placeholder="0.00" value={amount} onChange={(e) => setAmount(e.target.value)} onKeyDown={(e) => e.key === "Enter" && log()} aria-label="Total spent" />
            </label>
            <select className="inp" style={{ width: "auto" }} value={category} onChange={(e) => setCat(e.target.value)} aria-label="Category">
              {SPEND_CATS.map((c) => <option key={c}>{c}</option>)}
            </select>
            <button className="btn btn-primary" onClick={log} disabled={!(num(amount) > 0)}>Log it</button>
            <button className="btn btn-ghost" onClick={() => saveBudget({ pending: [] })} title="Don't log these"><X size={14} /> Skip</button>
          </div>
        </div>
      </div>
    </section>
  );
}

/** A one-line form for logging anything you spent. */
export function QuickSpend({ s, notify, defaultCat = "Groceries" }) {
  const [, spendApi] = s.spending;
  const [v, setV] = useState({ what: "", amount: "", category: defaultCat, date: todayISO() });
  const add = async () => {
    if (!(num(v.amount) > 0)) return;
    if (await spendApi.add({ ...v, what: v.what.trim() || v.category, amount: num(v.amount) }, `Logged ${money(num(v.amount))}.`)) setV({ ...v, what: "", amount: "" });
  };
  return (
    <div className="quick-spend">
      <input className="inp" placeholder="What was it?" value={v.what} onChange={(e) => setV({ ...v, what: e.target.value })} onKeyDown={(e) => e.key === "Enter" && add()} aria-label="What you bought" />
      <label className="money-inp"><span aria-hidden="true">$</span>
        <input className="inp" inputMode="decimal" placeholder="0.00" value={v.amount} onChange={(e) => setV({ ...v, amount: e.target.value })} onKeyDown={(e) => e.key === "Enter" && add()} aria-label="Amount" />
      </label>
      <select className="inp" value={v.category} onChange={(e) => setV({ ...v, category: e.target.value })} aria-label="Category">
        {SPEND_CATS.map((c) => <option key={c}>{c}</option>)}
      </select>
      <input className="inp" type="date" value={v.date} onChange={(e) => setV({ ...v, date: e.target.value })} aria-label="Date" />
      <button className="btn btn-primary" onClick={add} disabled={!(num(v.amount) > 0)}>Log</button>
    </div>
  );
}
