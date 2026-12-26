import { useRef, useState } from "react";
import { Plus, Trash2, ChevronLeft, ChevronRight, ShoppingCart, PiggyBank, Bell, Check, Pencil } from "lucide-react";
import { PageHead, Empty, Pill, Section, Tile, Toggle, Pin } from "../lib/ui";
import { money, num, shortDate, todayISO } from "../lib/util";
import { SPEND_CATS, SAVE_ACCOUNTS, paycheck, monthSummary, monthOf, monthName, shiftMonth, historyMonths, tickReminder, reminderDone, investedNow } from "../lib/budget";
import { PendingSpend, QuickSpend } from "../lib/SpendLog";

// Older Roth-limit settings are kept so nothing saved is lost; the page no longer uses them.
export const FINANCE_DEFAULTS = { limits: {}, tracked: [] };
const rid = () => Math.random().toString(36).slice(2, 9);
const ordinal = (n) => { n = Number(n) || 1; return n + (n % 10 === 1 && n !== 11 ? "st" : n % 10 === 2 && n !== 12 ? "nd" : n % 10 === 3 && n !== 13 ? "rd" : "th"); };

export default function FinancesPage({ s, notify }) {
  const [budget, saveBudget] = s.budget;
  const [spending, spendApi] = s.spending;
  const [contribs, contribApi] = s.contributions;
  const [reminders, remApi] = s.moneytodos;
  const today = todayISO();
  const thisMonth = monthOf(today);
  const [ym, setYm] = useState(thisMonth);
  const m = monthSummary(budget, spending, contribs, ym);
  const now = ym === thisMonth ? m : monthSummary(budget, spending, contribs, thisMonth);
  const months = historyMonths(budget).map((x) => monthSummary(budget, spending, contribs, x));
  const keptTotal = months.reduce((t, x) => t + x.kept, 0);
  const auto = (budget.auto || []).filter((a) => num(a.amount) > 0);
  const caps = budget.caps || {};
  const cats = [...new Set([...Object.keys(caps).filter((c) => num(caps[c]) > 0), ...Object.keys(m.byCat)])];
  const monthSpend = spending.filter((x) => monthOf(x.date) === ym).sort((a, b) => (b.date || "").localeCompare(a.date || ""));

  return (
    <>
      <PageHead title="Budget" />

      <PendingSpend s={s} notify={notify} style={{ marginBottom: 16 }} />

      <div className="mb-4" style={{ containerType: "inline-size" }}><div className="beside-tiles">
        <div className="grid gap-3 grid-cols-2 content-start">
        <Tile label="Left to spend" n={money(now.left, false)} tone={now.left < 0 ? "bad" : now.left < 150 ? "warn" : "good"} sub={`by the end of ${monthName(thisMonth, true).split(" ")[0]}`} />
        <Tile label="Paid so far" n={money(now.received, false)} sub={now.upcoming.length ? `of ${money(now.income, false)} · next ${shortDate(now.upcoming[0])}` : `all ${now.landed?.length || ""} paychecks in`} />
        <Tile label="Spent this month" n={money(now.spent, false)} sub={(() => { const n = spending.filter((x) => monthOf(x.date) === thisMonth).length; return `${n} ${n === 1 ? "thing" : "things"} logged`; })()} />
        {(() => {
          const opening = num(budget.opening), inAcct = opening + keptTotal, since = monthName(budget.start || thisMonth).split(" ")[0];
          return opening > 0
            ? <Tile label="In your account" n={money(inAcct, false)} tone={inAcct < 0 ? "bad" : "good"} sub={`about: ${money(opening, false)} on ${since} 1, ${keptTotal < 0 ? "−" : "+"}${money(Math.abs(keptTotal), false)} since`} />
            : <Tile label="Kept so far" n={money(keptTotal, false)} tone={keptTotal < 0 ? "bad" : "good"} sub={`left in your account since ${since}`} />;
        })()}
        </div>
        <Pin src="/art/shared/budget.jpg" wide pos="center 55%" tilt="2deg" />
      </div></div>

      <InvestedBar budget={budget} contribs={contribs} />

      <div className="grid gap-4 lg:grid-cols-2 items-start mb-4">
        <section className="panel p-4">
          <div className="flex items-center justify-between gap-2 mb-2">
            <h2 className="h2">{monthName(ym, true)}</h2>
            <div className="flex gap-1">
              <button className="btn btn-sm" aria-label="Previous month" onClick={() => setYm(shiftMonth(ym, -1))}><ChevronLeft size={14} /></button>
              {ym !== thisMonth && <button className="btn btn-sm" onClick={() => setYm(thisMonth)}>This month</button>}
              <button className="btn btn-sm" aria-label="Next month" onClick={() => setYm(shiftMonth(ym, 1))}><ChevronRight size={14} /></button>
            </div>
          </div>
          <table className="t money-t"><tbody>
            {m.approx ? <tr><td>Pay (about {(365 / (Number(budget.payEvery) || 14) / 12).toFixed(1)} paychecks a month)</td><td className="num" style={{ color: "var(--good)" }}>+{money(m.income)}</td></tr>
              : m.paydays.map((d) => <PayRow key={d} day={d} budget={budget} saveBudget={saveBudget} got={d <= today} />)}
            {(budget.bills || []).map((b) => (
              <tr key={b.id}><td>{b.name}{b.kind === "sub" && <span className="muted"> · subscription</span>}</td><td className="num">−{money(num(b.amount))}</td></tr>
            ))}
            {m.invested > 0 && <tr><td>Moved to investments</td><td className="num">−{money(m.invested)}</td></tr>}
            <tr><td>Spending you logged</td><td className="num">−{money(m.spent)}</td></tr>
            {m.upcoming.length > 0 && <tr className="money-total"><td><strong>Left so far</strong> <span className="muted">(pay that's landed)</span></td><td className="num"><strong style={{ color: m.kept < 0 ? "var(--bad)" : "var(--good)" }}>{money(m.kept)}</strong></td></tr>}
            <tr className={m.upcoming.length ? "" : "money-total"}><td><strong>{m.upcoming.length ? "By the end of the month" : ym < thisMonth ? "Kept" : "Left over"}</strong></td><td className="num"><strong style={{ color: m.left < 0 ? "var(--bad)" : "var(--good)" }}>{money(m.left)}</strong></td></tr>
          </tbody></table>
          <p className="muted" style={{ margin: "8px 0 0", fontSize: "0.8125rem" }}>
            {m.upcoming.length ? `${m.upcoming.length} more ${m.upcoming.length === 1 ? "paycheck" : "paychecks"} this month (${m.upcoming.map(shortDate).join(", ")}). ` : ""}Bills and subscriptions count from the start of the month.
            {m.approx && " Add a payday below to count paychecks as they land."}
          </p>
          {cats.length > 0 && (
            <div className="grid gap-2 mt-4">
              <h3 className="h3" style={{ margin: 0 }}>By category</h3>
              {cats.map((c) => {
                const got = m.byCat[c] || 0;
                const cap = num(caps[c]);
                const over = cap && got > cap;
                return (
                  <div key={c} style={{ fontSize: "0.875rem" }}>
                    <div className="flex justify-between"><span>{c}</span><span className={over ? "" : "muted"} style={over ? { color: "var(--bad)", fontWeight: 600 } : undefined}>{money(got, false)}{cap ? ` of ${money(cap, false)}` : ""}</span></div>
                    {cap > 0 && <div className="progress wide mt-1"><span style={{ width: `${Math.min(100, (got / cap) * 100)}%`, background: over ? "var(--bad)" : got > cap * 0.8 ? "var(--warn)" : "var(--accent)" }} /></div>}
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <div className="grid gap-4">
        <section className="panel p-4">
          <h2 className="h2">Log spending</h2>
          <p className="muted" style={{ margin: "2px 0 8px", fontSize: "0.8125rem" }}>Anything you buy. Ticking off groceries or a "buy …" to-do asks you for the price too.</p>
          <QuickSpend s={s} notify={notify} />
          <div className="mt-3">
            {monthSpend.length === 0 ? <p className="muted" style={{ margin: 0, fontSize: "0.875rem" }}>Nothing logged in {monthName(ym, true)}.</p> : (
              <table className="t"><tbody>{monthSpend.map((x) => (
                <tr key={x.id}>
                  <td style={{ width: "4.5rem" }} className="muted">{shortDate(x.date)}</td>
                  <td>{x.what}<div className="muted" style={{ fontSize: "0.75rem" }}>{x.category}</div></td>
                  <td className="num">{money(num(x.amount))}</td>
                  <td style={{ width: 28 }}><button className="btn btn-ghost btn-sm btn-danger" style={{ padding: "0 4px" }} aria-label={`Remove ${x.what}`} onClick={() => spendApi.remove(x.id, "Removed.")}><Trash2 size={12} /></button></td>
                </tr>
              ))}</tbody></table>
            )}
          </div>
        </section>
        <Pin src="/art/shared/underwater.jpg" wide tilt="-2deg" caption="financially underwater" className="pin-under" />
        </div>
      </div>


      <div className="grid gap-4 lg:grid-cols-2 items-start mb-4">
        <Cart s={s} notify={notify} left={now.left} />
        <Investing reminders={reminders} remApi={remApi} contribs={contribs} contribApi={contribApi} notify={notify} auto={auto} />
      </div>

      <Section title="Month by month" count={months.length}>
        <div style={{ overflowX: "auto" }}>
          <table className="t"><thead><tr><th>Month</th><th className="num">Paid</th><th className="num">Bills</th><th className="num">Spent</th><th className="num">Invested</th><th className="num">Kept</th></tr></thead>
            <tbody>
              {months.map((x) => (
                <tr key={x.ym}><td>{monthName(x.ym)}{x.ym === thisMonth && <span className="muted"> · so far</span>}</td><td className="num">{money(x.received, false)}</td><td className="num">{money(x.bills, false)}</td><td className="num">{money(x.spent, false)}</td><td className="num">{money(x.invested, false)}</td><td className="num" style={{ color: x.kept < 0 ? "var(--bad)" : "var(--good)", fontWeight: 600 }}>{money(x.kept, false)}</td></tr>
              ))}
              <tr className="money-total"><td><strong>Total kept</strong></td><td /><td /><td /><td /><td className="num"><strong style={{ color: keptTotal < 0 ? "var(--bad)" : "var(--good)" }}>{money(keptTotal, false)}</strong></td></tr>
            </tbody>
          </table>
        </div>
      </Section>

      <section className="panel p-4 mt-4">
        <Toggle label={<strong>Pay, bills and limits</strong>} defaultOpen={!budget.payday}>
          <Setup budget={budget} saveBudget={saveBudget} />
        </Toggle>
      </section>
    </>
  );
}

/** One paycheck in the month. Click the amount to change it when a paycheck comes in different. */
function PayRow({ day, budget, saveBudget, got }) {
  const [editing, setEditing] = useState(false);
  const amount = paycheck(budget, day);
  const changed = budget.paid?.[day] != null && budget.paid[day] !== "";
  const done = useRef(false);
  const save = (v) => {
    if (done.current) return;
    done.current = true;
    setEditing(false);
    const n = v.trim() === "" ? null : num(v);
    const paid = { ...(budget.paid || {}) };
    if (n == null || n === num(budget.pay)) delete paid[day]; else paid[day] = n;
    saveBudget({ paid });
  };
  return (
    <tr>
      <td>Paycheck · {shortDate(day)} {got ? <Pill tone="good">in</Pill> : <Pill tone="neutral">coming</Pill>}{changed && <span className="muted" style={{ fontSize: "0.75rem" }}> · usual {money(num(budget.pay), false)}</span>}</td>
      <td className="num" style={{ color: got ? "var(--good)" : "var(--muted)" }}>
        {editing ? (
          <span className="money-inp" style={{ width: "7rem" }}><span aria-hidden="true">$</span>
            <input className="inp" autoFocus inputMode="decimal" defaultValue={amount} aria-label={`Paycheck on ${shortDate(day)}`}
              onBlur={(e) => save(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") save(e.currentTarget.value); if (e.key === "Escape") { done.current = true; setEditing(false); } }} />
          </span>
        ) : (
          <button className="linkish pay-amt" onClick={() => { done.current = false; setEditing(true); }} title="Change this paycheck" aria-label={`Paycheck on ${shortDate(day)}: ${money(amount)}. Change it`}>
            +{money(amount)} <Pencil size={11} aria-hidden="true" />
          </button>
        )}
      </td>
    </tr>
  );
}

/** Things you're thinking of buying. "Bought it" logs it as spending. */
function Cart({ s, notify, left }) {
  const [budget, saveBudget] = s.budget;
  const [, spendApi] = s.spending;
  const cart = budget.cart || [];
  const [v, setV] = useState({ name: "", price: "", cat: "Shopping" });
  const total = cart.reduce((t, x) => t + num(x.price), 0);
  const add = () => {
    if (!v.name.trim()) return;
    saveBudget({ cart: [...cart, { id: rid(), name: v.name.trim(), price: num(v.price), cat: v.cat }] });
    setV({ ...v, name: "", price: "" });
  };
  const bought = async (x) => {
    if (await spendApi.add({ date: todayISO(), amount: num(x.price), what: x.name, category: x.cat || "Shopping" }, `Bought ${x.name}: ${money(num(x.price))} logged.`)) saveBudget({ cart: cart.filter((c) => c.id !== x.id) });
  };
  return (
    <section className="panel p-4">
      <h2 className="h2 flex items-center gap-2"><ShoppingCart size={17} /> Shopping cart</h2>
      <p className="muted" style={{ margin: "2px 0 8px", fontSize: "0.8125rem" }}>Things you want. See what they'd leave you with before you buy.</p>
      <div className="flex flex-wrap gap-2">
        <input className="inp" style={{ flex: "1 1 10rem" }} placeholder="What do you want?" value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} onKeyDown={(e) => e.key === "Enter" && add()} aria-label="Item" />
        <label className="money-inp" style={{ width: "7rem" }}><span aria-hidden="true">$</span><input className="inp" inputMode="decimal" placeholder="0.00" value={v.price} onChange={(e) => setV({ ...v, price: e.target.value })} onKeyDown={(e) => e.key === "Enter" && add()} aria-label="Price" /></label>
        <select className="inp" style={{ width: "auto" }} value={v.cat} onChange={(e) => setV({ ...v, cat: e.target.value })} aria-label="Category">{SPEND_CATS.map((c) => <option key={c}>{c}</option>)}</select>
        <button className="btn" onClick={add} disabled={!v.name.trim()}><Plus size={14} /> Add</button>
      </div>
      {cart.length === 0 ? <p className="muted" style={{ margin: "10px 0 0", fontSize: "0.875rem" }}>Your cart is empty.</p> : (
        <>
          <table className="t mt-2"><tbody>{cart.map((x) => (
            <tr key={x.id}>
              <td>{x.name}<div className="muted" style={{ fontSize: "0.75rem" }}>{x.cat}</div></td>
              <td className="num">{money(num(x.price))}</td>
              <td style={{ width: "1%", whiteSpace: "nowrap" }}>
                <button className="btn btn-sm" onClick={() => bought(x)}><Check size={13} /> Bought it</button>
                <button className="btn btn-ghost btn-sm btn-danger" style={{ padding: "0 4px" }} aria-label={`Remove ${x.name}`} onClick={() => saveBudget({ cart: cart.filter((c) => c.id !== x.id) })}><Trash2 size={12} /></button>
              </td>
            </tr>
          ))}</tbody></table>
          <p style={{ margin: "8px 0 0", fontSize: "0.875rem" }}>
            Cart: <strong>{money(total)}</strong>. Buying it all leaves <strong style={{ color: left - total < 0 ? "var(--bad)" : "var(--good)" }}>{money(left - total)}</strong> for the rest of the month.
          </p>
        </>
      )}
    </section>
  );
}

/** A slim bar: brokerage + Roth together, filling toward the next $5,000. */
function InvestedBar({ budget, contribs }) {
  const { total, added, since } = investedNow(budget, contribs);
  if (!(num(budget.invested) > 0) && !added) return null;
  const step = 5000;
  const next = Math.floor(total / step) * step + step;
  const pct = Math.max(2, Math.min(100, ((total - (next - step)) / step) * 100));
  const sinceDay = since ? new Date(since).toLocaleDateString(undefined, { month: "short", day: "numeric" }) : "";
  return (
    <section className="panel invested-bar mb-4" aria-label="Invested">
      <div className="flex items-baseline justify-between gap-3 flex-wrap">
        <span className="flex items-baseline gap-2"><PiggyBank size={15} style={{ color: "var(--good)", alignSelf: "center" }} />
          <strong style={{ fontSize: "1.0625rem" }}>{money(total, false)}</strong>
          <span className="muted" style={{ fontSize: "0.8125rem" }}>invested · brokerage + Roth{added ? ` · +${money(added, false)} logged since ${sinceDay}` : ""}</span></span>
        <span className="muted" style={{ fontSize: "0.8125rem" }}>{money(next - total, false)} to {money(next, false)}</span>
      </div>
      <div className="invested-track" role="progressbar" aria-valuemin={next - step} aria-valuemax={next} aria-valuenow={Math.round(total)}><span style={{ width: `${pct}%` }} /></div>
    </section>
  );
}

/** Reminders to invest (they show on My day) and a log of what you've put in beyond the automatic transfer. */
function Investing({ reminders, remApi, contribs, contribApi, notify, auto }) {
  const today = todayISO();
  const [r, setR] = useState({ text: "Invest", due: today, amount: "", account: "Roth IRA", repeat: "once" });
  const [c, setC] = useState({ date: today, amount: "", kind: "Roth IRA" });
  const year = today.slice(0, 4);
  const thisYear = contribs.filter((x) => (x.date || "").startsWith(year)).sort((a, b) => (b.date || "").localeCompare(a.date || ""));
  const yearTotal = thisYear.reduce((t, x) => t + num(x.amount), 0);
  const open = [...reminders].sort((a, b) => reminderDone(a, today) - reminderDone(b, today) || (a.due || "").localeCompare(b.due || ""));
  const addReminder = async () => {
    if (!r.text.trim()) return;
    if (await remApi.add({ ...r, text: r.text.trim(), amount: num(r.amount) || "", done: false }, "Reminder added. It'll show on My day.")) setR({ ...r, amount: "" });
  };
  const addContrib = async () => {
    if (!(num(c.amount) > 0)) return;
    if (await contribApi.add({ ...c, amount: num(c.amount), taxYear: c.date.slice(0, 4) }, `Logged ${money(num(c.amount))} to ${c.kind}.`)) setC({ ...c, amount: "" });
  };
  return (
    <section className="panel p-4">
      <h2 className="h2 flex items-center gap-2"><PiggyBank size={17} /> Investing</h2>
      <p className="muted" style={{ margin: "2px 0 10px", fontSize: "0.8125rem" }}>
        {auto.length ? auto.map((a) => `${money(num(a.amount), false)} a month goes to your ${a.account} on its own${a.from > monthOf(today) ? `, starting ${monthName(a.from, true)}` : ""}, logged on the ${ordinal(a.day)}.`).join(" ") : "Nothing goes in on its own."} Logged this year: <strong>{money(yearTotal, false)}</strong>.
      </p>

      <h3 className="h3 flex items-center gap-1" style={{ margin: "0 0 4px" }}><Bell size={14} /> Reminders</h3>
      {open.length === 0 && <p className="muted" style={{ margin: "0 0 6px", fontSize: "0.875rem" }}>None yet. Add one and it'll show up on My day that day.</p>}
      {open.map((x) => {
        const done = reminderDone(x, today);
        return (
          <div key={x.id} className="row">
            <input type="checkbox" checked={done} onChange={() => tickReminder(x, { remApi, contribApi, contribs, notify })} aria-label={`Done: ${x.text}`} />
            <span style={{ flex: 1 }} className={done ? "done-text" : ""}>{x.text}{num(x.amount) > 0 && <span className="muted"> · {money(num(x.amount), false)} to {x.account}</span>}</span>
            {x.repeat === "monthly" && <Pill tone="neutral">monthly</Pill>}
            {x.due && <Pill tone={!done && x.due < today ? "bad" : "neutral"}>{shortDate(x.due)}</Pill>}
            <button className="btn btn-ghost btn-sm btn-danger x" style={{ padding: "0 4px" }} aria-label={`Remove ${x.text}`} onClick={() => remApi.remove(x.id)}><Trash2 size={12} /></button>
          </div>
        );
      })}
      <div className="flex flex-wrap gap-2 mt-2">
        <input className="inp" style={{ flex: "1 1 8rem" }} value={r.text} onChange={(e) => setR({ ...r, text: e.target.value })} aria-label="Reminder" />
        <input className="inp" type="date" style={{ width: "9.5rem" }} value={r.due} onChange={(e) => setR({ ...r, due: e.target.value })} aria-label="On" />
        <label className="money-inp" style={{ width: "6.5rem" }}><span aria-hidden="true">$</span><input className="inp" inputMode="decimal" placeholder="amount" value={r.amount} onChange={(e) => setR({ ...r, amount: e.target.value })} aria-label="Amount (optional)" /></label>
        <select className="inp" style={{ width: "auto" }} value={r.account} onChange={(e) => setR({ ...r, account: e.target.value })} aria-label="Account">{SAVE_ACCOUNTS.map((a) => <option key={a}>{a}</option>)}</select>
        <select className="inp" style={{ width: "auto" }} value={r.repeat} onChange={(e) => setR({ ...r, repeat: e.target.value })} aria-label="Repeat"><option value="once">Once</option><option value="monthly">Every month</option></select>
        <button className="btn" onClick={addReminder}><Plus size={14} /> Add</button>
      </div>
      <p className="muted" style={{ margin: "4px 0 0", fontSize: "0.75rem" }}>Ticking a reminder with an amount logs that contribution for you.</p>

      <h3 className="h3" style={{ margin: "14px 0 4px" }}>Log a contribution</h3>
      <div className="flex flex-wrap gap-2">
        <input className="inp" type="date" style={{ width: "9.5rem" }} value={c.date} onChange={(e) => setC({ ...c, date: e.target.value })} aria-label="Date" />
        <label className="money-inp" style={{ width: "7rem" }}><span aria-hidden="true">$</span><input className="inp" inputMode="decimal" placeholder="0.00" value={c.amount} onChange={(e) => setC({ ...c, amount: e.target.value })} onKeyDown={(e) => e.key === "Enter" && addContrib()} aria-label="Amount" /></label>
        <select className="inp" style={{ width: "auto" }} value={c.kind} onChange={(e) => setC({ ...c, kind: e.target.value })} aria-label="Account">{SAVE_ACCOUNTS.map((a) => <option key={a}>{a}</option>)}</select>
        <button className="btn btn-primary" onClick={addContrib} disabled={!(num(c.amount) > 0)}>Log</button>
      </div>
      {thisYear.length > 0 && (
        <table className="t mt-2"><tbody>{thisYear.slice(0, 8).map((x) => (
          <tr key={x.id}>
            <td style={{ width: "4.5rem" }} className="muted">{shortDate(x.date)}</td><td>{x.kind}{x.notes && <span className="muted"> · {x.notes}</span>}</td><td className="num">{money(num(x.amount))}</td>
            <td style={{ width: 28 }}><button className="btn btn-ghost btn-sm btn-danger" style={{ padding: "0 4px" }} aria-label="Remove contribution" onClick={() => contribApi.remove(x.id, "Removed.")}><Trash2 size={12} /></button></td>
          </tr>
        ))}</tbody></table>
      )}
    </section>
  );
}

/** Your pay, the bills that go out on their own, and monthly limits per category. */
function Setup({ budget, saveBudget }) {
  const bills = budget.bills || [];
  const caps = budget.caps || {};
  const setBill = (id, patch) => saveBudget({ bills: bills.map((b) => (b.id === id ? { ...b, ...patch } : b)) });
  return (
    <div className="grid gap-4 mt-3 lg:grid-cols-3">
      <div className="grid gap-2 content-start">
        <h3 className="h3" style={{ margin: 0 }}>Pay</h3>
        <label className="lbl">Invested right now (brokerage + Roth)
          <span className="money-inp"><span aria-hidden="true">$</span><input className="inp" inputMode="decimal" defaultValue={budget.invested || ""} placeholder="0" onBlur={(e) => { const v = num(e.target.value); if (v !== num(budget.invested)) saveBudget({ invested: v, investedAt: Date.now() }); }} /></span>
          <span className="muted" style={{ fontSize: "0.75rem", fontWeight: 400 }}>Contributions to them you log after this are added on.</span>
        </label>
        <label className="lbl">In your account on {monthName(budget.start || monthOf(todayISO()), true).split(" ")[0]} 1, before any spending
          <span className="money-inp"><span aria-hidden="true">$</span><input className="inp" inputMode="decimal" defaultValue={budget.opening || ""} placeholder="0" onBlur={(e) => saveBudget({ opening: num(e.target.value) })} /></span>
        </label>
        <label className="lbl">Usual take-home per paycheck
          <span className="money-inp"><span aria-hidden="true">$</span><input className="inp" inputMode="decimal" defaultValue={budget.pay} onBlur={(e) => saveBudget({ pay: num(e.target.value) })} /></span>
        </label>
        <label className="lbl">Paid every
          <select className="inp" value={budget.payEvery} onChange={(e) => saveBudget({ payEvery: Number(e.target.value) })}><option value={7}>week</option><option value={14}>2 weeks</option></select>
        </label>
        <label className="lbl">Any one payday
          <input className="inp" type="date" value={budget.payday || ""} onChange={(e) => saveBudget({ payday: e.target.value })} />
        </label>
        <p className="muted" style={{ margin: 0, fontSize: "0.75rem" }}>Each paycheck is added on its day, so you see the month as it really goes.</p>
        <h3 className="h3" style={{ margin: "10px 0 0" }}>Goes to investments on its own</h3>
        {(budget.auto || []).map((a) => {
          const setAuto = (patch) => saveBudget({ auto: (budget.auto || []).map((x) => (x.id === a.id ? { ...x, ...patch } : x)) });
          return (
            <div key={a.id} className="grid gap-2" style={{ gridTemplateColumns: "1fr 1fr" }}>
              <span className="money-inp" style={{ width: "auto" }}><span aria-hidden="true">$</span><input className="inp" inputMode="decimal" defaultValue={a.amount} onBlur={(e) => setAuto({ amount: num(e.target.value) })} aria-label="Amount each month" /></span>
              <select className="inp" value={a.account} onChange={(e) => setAuto({ account: e.target.value })} aria-label="Account">{SAVE_ACCOUNTS.map((x) => <option key={x}>{x}</option>)}</select>
              <label className="lbl" style={{ margin: 0 }}>Day of the month<input className="inp" type="number" min="1" max="31" defaultValue={a.day} onBlur={(e) => setAuto({ day: Math.min(31, Math.max(1, Number(e.target.value) || 1)) })} /></label>
              <label className="lbl" style={{ margin: 0 }}>Starting<input className="inp" type="month" value={a.from || ""} onChange={(e) => setAuto({ from: e.target.value })} /></label>
            </div>
          );
        })}
      </div>
      <div className="grid gap-2 content-start">
        <h3 className="h3" style={{ margin: 0 }}>Bills and subscriptions</h3>
        {bills.map((b) => (
          <div key={b.id} className="flex gap-2 items-center">
            <input className="inp" style={{ flex: 1, minWidth: 0 }} defaultValue={b.name} onBlur={(e) => e.target.value.trim() && setBill(b.id, { name: e.target.value.trim() })} aria-label="Name" />
            <span className="money-inp" style={{ width: "6.5rem" }}><span aria-hidden="true">$</span><input className="inp" inputMode="decimal" defaultValue={b.amount} onBlur={(e) => setBill(b.id, { amount: num(e.target.value) })} aria-label={`${b.name} amount`} /></span>
            <select className="inp" style={{ width: "auto" }} value={b.kind} onChange={(e) => setBill(b.id, { kind: e.target.value })} aria-label={`${b.name} kind`}><option value="bill">Bill</option><option value="sub">Subscription</option></select>
            <button className="btn btn-ghost btn-sm btn-danger" style={{ padding: "0 4px" }} aria-label={`Remove ${b.name}`} onClick={() => saveBudget({ bills: bills.filter((x) => x.id !== b.id) })}><Trash2 size={12} /></button>
          </div>
        ))}
        <button className="btn btn-sm" style={{ justifySelf: "start" }} onClick={() => saveBudget({ bills: [...bills, { id: rid(), name: "New bill", amount: 0, kind: "bill" }] })}><Plus size={13} /> Add a bill</button>
      </div>
      <div className="grid gap-2 content-start">
        <h3 className="h3" style={{ margin: 0 }}>Monthly limits</h3>
        {SPEND_CATS.map((cat) => (
          <label key={cat} className="flex gap-2 items-center" style={{ fontSize: "0.875rem" }}>
            <span style={{ flex: 1 }}>{cat}</span>
            <span className="money-inp" style={{ width: "6.5rem" }}><span aria-hidden="true">$</span><input className="inp" inputMode="decimal" placeholder="none" defaultValue={caps[cat] ?? ""} onBlur={(e) => saveBudget({ caps: { ...caps, [cat]: e.target.value === "" ? "" : num(e.target.value) } })} aria-label={`${cat} limit`} /></span>
          </label>
        ))}
      </div>
    </div>
  );
}
