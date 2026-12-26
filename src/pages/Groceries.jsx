import { useState } from "react";
import { Plus, Pencil, Trash2, Check, ShoppingCart } from "lucide-react";
import { PageHead, Empty, Pill, FormModal, Confirm, Seg, Toggle, opts, Pin } from "../lib/ui";
import { themeOf } from "../lib/themes";
import { addPending } from "../lib/budget";
import { PendingSpend } from "../lib/SpendLog";
import { daysUntil, shortDate, todayISO, addDays, dueTone } from "../lib/util";

export const PLACES = ["Fridge", "Freezer", "Pantry"];
export const SECTIONS = ["🥬 Vegetables", "🍎 Fruit", "🥯 Bread and grains", "🥚 Dairy and eggs", "🍗 Protein", "🧊 Frozen", "🥫 Pantry", "🍪 Snacks", "🧴 Household", "🛍️ Other"];
const GUESS = [
  ["🥬 Vegetables", "pepper|mushroom|lettuce|leaves|spinach|kale|onion|garlic|carrot|broccoli|pea|tomato|cucumber|potato|zucchini|cabbage|celery|scallion|cilantro|herb|greens|avocado|corn"],
  ["🍎 Fruit", "banana|apple|berr|grape|orange|lemon|lime|mango|pear|peach|melon|kiwi|cherr|fruit"],
  ["🧊 Frozen", "frozen|ice cream|dumpling|burger"],
  ["🥯 Bread and grains", "bread|bagel|tortilla|rice|pasta|noodle|oat|cereal|grain|flour|quinoa"],
  ["🥚 Dairy and eggs", "milk|egg|yogurt|cheese|butter|cream|paneer|tofu"],
  ["🍗 Protein", "chicken|beef|pork|fish|salmon|shrimp|turkey|tempeh|bean|lentil|chickpea"],
  ["🍪 Snacks", "chip|cookie|cracker|chocolate|snack|bar|nut|popcorn"],
  ["🧴 Household", "soap|detergent|paper|towel|tissue|trash bag|sponge|shampoo|toothpaste|quarter"],
  ["🥫 Pantry", "sauce|oil|vinegar|spice|salt|sugar|honey|jam|peanut|can|soup|broth|tea|coffee"],
];
export const guessSection = (name) => (GUESS.find(([, re]) => new RegExp(re, "i").test(name || "")) || ["🛍️ Other"])[0];
const FIELDS = [
  { key: "name", label: "Item", required: true, wide: true },
  { key: "status", label: "List", type: "select", options: [{ value: "have", label: "I have it" }, { value: "buy", label: "Need to buy" }] },
  { key: "qty", label: "How much", placeholder: "1 carton, 2 lb…" },
  { key: "where", label: "Where it's kept", type: "select", options: opts(PLACES), when: (v) => v.status === "have" },
  { key: "useBy", label: "Use by (optional)", type: "date", when: (v) => v.status === "have" },
  { key: "buyBy", label: "Buy by (optional)", type: "date", when: (v) => v.status === "buy" },
  { key: "section", label: "Section", type: "select", options: opts(SECTIONS), when: (v) => v.status === "buy" },
  { key: "store", label: "Store (optional)", placeholder: "Trader Joe's, Costco…", when: (v) => v.status === "buy" },
  { key: "staple", label: "Staple", type: "checkbox", checkLabel: "Always keep this around (re-add to the list when it runs out)" },
  { key: "notes", label: "Notes", type: "textarea", wide: true },
];
const BLANK = { name: "", status: "have", qty: "", where: "Fridge", useBy: "", buyBy: "", store: "", staple: false, notes: "" };
const norm = (s) => String(s || "").trim().toLowerCase();

/** Add to the shopping list, skipping anything already on it. Returns how many were added. */
export async function addToShopping(food, api, items) {
  const onList = new Set(food.filter((f) => f.status === "buy").map((f) => norm(f.name)));
  const fresh = items.filter((it) => it.name && !onList.has(norm(it.name)));
  for (const it of fresh) await api.add({ status: "buy", qty: "", buyBy: "", store: "", staple: false, notes: "", section: guessSection(it.name), ...it });
  return fresh.length;
}

export default function GroceriesPage({ s, notify }) {
  const art = themeOf(s.look[0]).art;
  const [food, api] = s.food;
  const [place, setPlace] = useState("All");
  const [editing, setEditing] = useState(null);
  const [confirm, setConfirm] = useState(null);
  const [buyName, setBuyName] = useState("");
  const [buyBy, setBuyBy] = useState("");
  const [haveName, setHaveName] = useState("");
  const [haveWhere, setHaveWhere] = useState("Fridge");
  const [haveUse, setHaveUse] = useState("");

  const buy = food.filter((f) => f.status === "buy").sort((a, b) => (a.buyBy || "9999").localeCompare(b.buyBy || "9999") || norm(a.name).localeCompare(norm(b.name)));
  const have = food.filter((f) => f.status === "have" && (place === "All" || (f.where || "Fridge") === place))
    .sort((a, b) => (a.useBy || "9999").localeCompare(b.useBy || "9999") || norm(a.name).localeCompare(norm(b.name)));
  const stores = [...new Set(buy.map((f) => f.store).filter(Boolean))];

  const save = async (v) => {
    const { id, createdAt, ...rest } = v;
    if (rest.status === "buy" && !rest.section) rest.section = guessSection(rest.name);
    const ok = await (id ? api.update(id, rest, "Saved.") : api.add(rest, "Added."));
    if (ok) setEditing(null);
  };
  const quickBuy = async () => {
    if (!buyName.trim()) return;
    if (await addToShopping(food, api, [{ name: buyName.trim(), buyBy }]) === 0) notify(`${buyName.trim()} is already on the list.`);
    setBuyName(""); setBuyBy("");
  };
  const quickHave = async () => {
    if (!haveName.trim()) return;
    await api.add({ ...BLANK, name: haveName.trim(), where: haveWhere, useBy: haveUse });
    setHaveName(""); setHaveUse("");
  };
  const [budget, saveBudget] = s.budget;
  // Ticking something off also asks what the trip cost, so the budget stays right.
  const bought = async (f) => {
    if (await api.update(f.id, { status: "have", where: f.where || "Fridge", boughtOn: todayISO(), buyBy: "" }, `${f.name} moved to your kitchen.`)) addPending(budget, saveBudget, f.name, "Groceries");
  };
  const runningLow = async (f) => {
    const n = await addToShopping(food, api, [{ name: f.name, qty: f.qty || "", staple: !!f.staple, where: f.where }]);
    notify(n ? `${f.name} added to the shopping list.` : `${f.name} is already on the list.`);
  };
  const usedUp = async (f) => {
    const onList = buy.some((b) => norm(b.name) === norm(f.name));
    if (f.staple && !onList) await api.update(f.id, { status: "buy", useBy: "", buyBy: addDays(todayISO(), 3) }, `${f.name} is a staple, so it's back on the shopping list.`);
    else await api.remove(f.id, `${f.name} used up.`);
  };

  const expiring = food.filter((f) => f.status === "have" && f.useBy && daysUntil(f.useBy) <= 3);

  return (
    <>
      <PageHead photo={art.grocery2} title="Groceries and fridge">
        <button className="btn" onClick={() => setEditing({ ...BLANK, status: "buy" })}><ShoppingCart size={15} /> Add to shopping list</button>
        <button className="btn btn-primary" onClick={() => setEditing(BLANK)}><Plus size={15} /> Add to kitchen</button>
      </PageHead>

      <PendingSpend s={s} notify={notify} style={{ marginBottom: 16 }} />

      {expiring.length > 0 && (
        <section className="panel p-4 mb-4" style={{ borderColor: "var(--warn)" }}>
          <h2 className="h3">Use these soon</h2>
          <div className="flex flex-wrap gap-2 mt-2">
            {expiring.map((f) => <Pill key={f.id} tone={daysUntil(f.useBy) < 0 ? "bad" : "warn"}>{f.name} · {daysUntil(f.useBy) < 0 ? "past date" : daysUntil(f.useBy) === 0 ? "today" : `${daysUntil(f.useBy)}d`}</Pill>)}
          </div>
        </section>
      )}


      <div className="grid gap-4 lg:grid-cols-2 items-start">
        <div className="grid gap-4 content-start">
        <section className="panel">
          <div className="px-4 py-3" style={{ borderBottom: "1px solid var(--line)" }}>
            <h2 className="h2">Shopping list <span className="muted" style={{ fontWeight: 500 }}>({buy.length})</span></h2>
            {stores.length > 0 && <p className="muted" style={{ margin: "2px 0 0", fontSize: "0.8125rem" }}>Stores: {stores.join(", ")}</p>}
            <p className="muted" style={{ margin: "2px 0 0", fontSize: "0.8125rem" }}>Tick the box when it's in your bag, and it moves to your kitchen.</p>
          </div>
          <div className="flex gap-2 p-3" style={{ borderBottom: "1px solid var(--line)" }}>
            <input className="inp" placeholder="Add something to buy" value={buyName} onChange={(e) => setBuyName(e.target.value)} onKeyDown={(e) => e.key === "Enter" && quickBuy()} aria-label="Item to buy" />
            <input className="inp" type="date" style={{ width: "9.5rem" }} value={buyBy} onChange={(e) => setBuyBy(e.target.value)} aria-label="Buy by (optional)" title="Buy by (optional)" />
            <button className="btn" onClick={quickBuy} disabled={!buyName.trim()}><Plus size={14} /> Add</button>
          </div>
          {buy.length === 0 ? <Empty>Nothing to buy right now.</Empty> : (
            <div className="p-3">{SECTIONS.filter((sec) => buy.some((f) => (f.section || guessSection(f.name)) === sec)).map((sec) => (
              <Toggle key={sec} defaultOpen label={<strong style={{ display: "inline-flex", gap: 6 }}>{sec} <span className="muted" style={{ fontWeight: 600 }}>{buy.filter((f) => (f.section || guessSection(f.name)) === sec).length}</span></strong>}>
                {buy.filter((f) => (f.section || guessSection(f.name)) === sec).map((f) => (
                  <div key={f.id} className="row">
                    <input type="checkbox" checked={false} onChange={() => bought(f)} aria-label={`Bought ${f.name}`} title="Bought it: move to the kitchen" />
                    <span style={{ flex: 1 }}>
                      {f.name}{f.qty && <span className="muted"> · {f.qty}</span>}
                      {(f.store || f.notes) && <span className="muted" style={{ fontSize: "0.8125rem" }}> · {[f.store, f.notes].filter(Boolean).join(" · ")}</span>}
                    </span>
                    {f.buyBy && <Pill tone={dueTone(f.buyBy, 2)}>{daysUntil(f.buyBy) < 0 ? "Overdue" : "By"} {shortDate(f.buyBy)}</Pill>}
                    <button className="btn btn-ghost btn-sm x" aria-label={`Edit ${f.name}`} onClick={() => setEditing({ ...BLANK, ...f })}><Pencil size={13} /></button>
                    <button className="btn btn-ghost btn-sm btn-danger x" aria-label={`Remove ${f.name}`} onClick={() => api.remove(f.id)}><Trash2 size={13} /></button>
                  </div>
                ))}
              </Toggle>
            ))}</div>
          )}
        </section>
        <Pin src={art.grocery} tilt="-2.5deg" className="pin-col pin-big" />
        </div>

        <section className="panel">
          <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3" style={{ borderBottom: "1px solid var(--line)" }}>
            <h2 className="h2">In the kitchen <span className="muted" style={{ fontWeight: 500 }}>({food.filter((f) => f.status === "have").length})</span></h2>
            <Seg value={place} options={["All", ...PLACES]} onChange={setPlace} label="Where" />
          </div>
          <div className="flex flex-wrap gap-2 p-3" style={{ borderBottom: "1px solid var(--line)" }}>
            <input className="inp" style={{ flex: "1 1 10rem" }} placeholder="Add something you have" value={haveName} onChange={(e) => setHaveName(e.target.value)} onKeyDown={(e) => e.key === "Enter" && quickHave()} aria-label="Item you have" />
            <select className="inp" style={{ width: "7rem" }} value={haveWhere} onChange={(e) => setHaveWhere(e.target.value)} aria-label="Where">{PLACES.map((p) => <option key={p}>{p}</option>)}</select>
            <input className="inp" type="date" style={{ width: "9.5rem" }} value={haveUse} onChange={(e) => setHaveUse(e.target.value)} aria-label="Use by (optional)" title="Use by (optional)" />
            <button className="btn" onClick={quickHave} disabled={!haveName.trim()}><Plus size={14} /> Add</button>
          </div>
          {have.length === 0 ? <Empty>{place === "All" ? "Nothing logged yet. Add what's in your fridge, freezer and pantry." : `Nothing in the ${place.toLowerCase()}.`}</Empty> : (
            <table className="t"><tbody>{have.map((f) => (
              <tr key={f.id}>
                <td>
                  <strong>{f.name}</strong>{f.qty && <span className="muted"> · {f.qty}</span>}
                  {f.staple && <> <Pill>Staple</Pill></>}
                  <div className="muted" style={{ fontSize: "0.8125rem" }}>{[place === "All" && (f.where || "Fridge"), f.boughtOn && `bought ${shortDate(f.boughtOn)}`, f.notes].filter(Boolean).join(" · ")}</div>
                </td>
                <td>{f.useBy && <Pill tone={dueTone(f.useBy, 3)}>{daysUntil(f.useBy) < 0 ? "Past" : "Use by"} {shortDate(f.useBy)}</Pill>}</td>
                <td className="num" style={{ whiteSpace: "nowrap" }}>
                  <button className="btn btn-sm" onClick={() => runningLow(f)} title="Add to the shopping list and keep it here">Running low</button>{" "}
                  <button className="btn btn-sm" onClick={() => usedUp(f)}>Used up</button>
                  <button className="btn btn-ghost btn-sm" aria-label={`Edit ${f.name}`} onClick={() => setEditing({ ...BLANK, ...f })}><Pencil size={14} /></button>
                  <button className="btn btn-ghost btn-sm btn-danger" aria-label={`Delete ${f.name}`} onClick={() => setConfirm(f)}><Trash2 size={14} /></button>
                </td>
              </tr>
            ))}</tbody></table>
          )}
        </section>
      </div>


      {editing && <FormModal title={editing.id ? `Edit ${editing.name}` : editing.status === "buy" ? "Add to shopping list" : "Add to kitchen"} fields={FIELDS} initial={editing}
        onSave={save} onClose={() => setEditing(null)} saveLabel={editing.id ? "Save" : "Add"} />}
      {confirm && <Confirm title={`Delete ${confirm.name}?`} body="It will be removed from your kitchen list." action="Delete"
        onConfirm={() => api.remove(confirm.id)} onClose={() => setConfirm(null)} />}
    </>
  );
}
