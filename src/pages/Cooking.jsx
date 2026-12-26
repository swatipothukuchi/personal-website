import { useState } from "react";
import { themeOf } from "../lib/themes";
import { Plus, Pencil, Trash2, Star, ExternalLink, ShoppingCart, Check } from "lucide-react";
import { PageHead, Empty, Pill, FormModal, Confirm, Modal } from "../lib/ui";
import { addToShopping } from "./Groceries";

const RECIPE_FIELDS = [
  { key: "name", label: "Dish", required: true, wide: true, placeholder: "Peanut noodles" },
  { key: "ingredients", label: "Ingredients, one per line", type: "textarea", wide: true, hint: "Amounts are optional (\"2 cups rice\" or just \"rice\")." },
  { key: "link", label: "Link (optional)", placeholder: "https://…" },
  { key: "steps", label: "How to make it (optional)", type: "textarea", wide: true },
];
const RECIPE_BLANK = { name: "", ingredients: "", link: "", steps: "", favorite: false };

const UNITS = /\b(cups?|c|tbsps?|tablespoons?|tsps?|teaspoons?|g|grams?|kg|oz|ounces?|lbs?|pounds?|ml|l|liters?|cans?|cloves?|pinch(es)?|handfuls?|bunch(es)?|slices?|pieces?|packages?|pkgs?|large|medium|small|of)\b/g;
/** "2 cups cooked rice, rinsed" -> "cooked rice" */
export const ingredientCore = (line) => String(line).toLowerCase().split(/[,(]/)[0]
  .replace(/[\d½¼¾⅓⅔/.\-–]+/g, " ").replace(UNITS, " ").replace(/\s+/g, " ").trim();
const lines = (r) => String(r.ingredients || "").split("\n").map((l) => l.trim()).filter(Boolean);
const singular = (w) => w.replace(/(es|s)$/, "");
function inKitchen(core, haveNames) {
  if (!core) return true;
  const c = singular(core);
  return haveNames.some((n) => n && (core.includes(n) || n.includes(core) || singular(n) === c || c.includes(singular(n))));
}
export function recipeCoverage(r, food) {
  const have = food.filter((f) => f.status === "have").map((f) => f.name.trim().toLowerCase());
  const list = lines(r).map((l) => ({ line: l, core: ingredientCore(l) }));
  const rows = list.map((x) => ({ ...x, have: inKitchen(x.core, have) }));
  return { rows, have: rows.filter((x) => x.have).length, total: rows.length, missing: rows.filter((x) => !x.have) };
}

export default function CookingPage({ s, notify }) {
  const [recipes, rApi] = s.recipes;
  const [food, fApi] = s.food;
  const [editRecipe, setEditRecipe] = useState(null);
  const [viewRecipe, setViewRecipe] = useState(null);
  const [confirm, setConfirm] = useState(null);
  const [shopping, setShopping] = useState(null);
  const [q, setQ] = useState("");
  const art = themeOf(s.look[0]).art.cooking;

  const shown = recipes
    .filter((r) => !q || `${r.name} ${r.ingredients}`.toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => (b.favorite ? 1 : 0) - (a.favorite ? 1 : 0) || a.name.localeCompare(b.name));

  const saveRecipe = async (v) => {
    const { id, createdAt, ...rest } = v;
    const ok = await (id ? rApi.update(id, rest, "Recipe saved.") : rApi.add(rest, "Recipe added."));
    if (ok) setEditRecipe(null);
  };
  const recipeShopping = (r) => setShopping(recipeCoverage(r, food).missing.map((x) => ({ key: x.core || x.line, name: x.core || x.line, line: x.line, forMeal: r.name, pick: true })));
  const addPicked = async () => {
    const n = await addToShopping(food, fApi, shopping.filter((x) => x.pick).map((x) => ({ name: x.name, notes: `for ${x.forMeal}` })));
    notify(n ? `Added ${n} item${n > 1 ? "s" : ""} to your shopping list.` : "Everything was already on the list.");
    setShopping(null);
  };

  return (
    <>
      <PageHead title="Recipes" sub="Dishes you like and what goes in them.">
        <button className="btn btn-primary" onClick={() => setEditRecipe(RECIPE_BLANK)}><Plus size={15} /> Add a recipe</button>
      </PageHead>

      {recipes.length > 3 && (
        <div className="mb-3">
          <input className="inp" style={{ maxWidth: "18rem" }} placeholder="Search dishes or ingredients" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search recipes" />
        </div>
      )}
      <div className="recipe-grid">
        {art && !q && <figure className="pic-card"><img src={art} alt="" /></figure>}
        {shown.length === 0 ? (
          <section className="panel" style={{ display: "grid", alignContent: "center" }}><Empty action={!recipes.length && <button className="btn" onClick={() => setEditRecipe(RECIPE_BLANK)}><Plus size={15} /> Add your first recipe</button>}>
            {recipes.length ? "No recipes match." : "No recipes yet. Add a dish you like and what it needs."}
          </Empty></section>
        ) : shown.map((r) => {
          const c = recipeCoverage(r, food);
          return (
            <article key={r.id} className="recipe-card">
              <div className="flex items-start justify-between gap-2">
                <button className="recipe-name linkish" onClick={() => setViewRecipe(r)}>{r.name}</button>
                <button className="tb" aria-label={r.favorite ? "Unfavorite" : "Favorite"} title={r.favorite ? "Unfavorite" : "Favorite"} onClick={() => rApi.update(r.id, { favorite: !r.favorite })}>
                  <Star size={15} fill={r.favorite ? "currentColor" : "none"} style={{ color: r.favorite ? "var(--warn)" : undefined }} />
                </button>
              </div>
              {c.total > 0 ? (
                <ul className="recipe-ings">
                  {c.rows.map((x, i) => <li key={i} className={x.have ? "have" : ""}>{x.line}{x.have && <Check size={12} aria-label="in your kitchen" />}</li>)}
                </ul>
              ) : <p className="muted" style={{ margin: 0, fontSize: "0.875rem" }}>No ingredients yet.</p>}
              <div className="recipe-foot">
                {c.missing.length > 0
                  ? <button className="btn btn-sm" onClick={() => recipeShopping(r)} title="Add what's missing to your shopping list"><ShoppingCart size={13} /> Need {c.missing.length}</button>
                  : c.total > 0 && <span className="muted" style={{ fontSize: "0.8125rem" }}>You have everything</span>}
                <span style={{ flex: 1 }} />
                {r.link && <a className="tb" href={r.link} target="_blank" rel="noreferrer" aria-label="Original recipe" title="Original recipe"><ExternalLink size={14} /></a>}
                <button className="tb" aria-label={`Edit ${r.name}`} title="Edit" onClick={() => setEditRecipe({ ...RECIPE_BLANK, ...r })}><Pencil size={14} /></button>
                <button className="tb" aria-label={`Delete ${r.name}`} title="Delete" onClick={() => setConfirm(r)}><Trash2 size={14} /></button>
              </div>
            </article>
          );
        })}
      </div>

      {viewRecipe && (() => {
        const r = recipes.find((x) => x.id === viewRecipe.id) || viewRecipe;
        const c = recipeCoverage(r, food);
        return (
          <Modal title={r.name} onClose={() => setViewRecipe(null)} width={600}>
            {r.link && <a className="btn btn-sm" href={r.link} target="_blank" rel="noreferrer"><ExternalLink size={13} /> Original recipe</a>}
            {c.total > 0 && <>
              <h3 className="h3 mt-3 mb-2">Ingredients</h3>
              <ul className="recipe-ings">{c.rows.map((x, i) => <li key={i} className={x.have ? "have" : ""}>{x.line}{x.have && <Check size={12} aria-label="in your kitchen" />}</li>)}</ul>
              <p className="muted" style={{ fontSize: "0.75rem", margin: "6px 0 0" }}>A check means it's on your kitchen list. Matching is by name, so double-check.</p>
            </>}
            {r.steps && <><h3 className="h3 mt-4 mb-1">How to make it</h3><div className="rich" style={{ fontSize: "0.9rem", whiteSpace: "pre-wrap" }}>{r.steps}</div></>}
            {r.notes && <><h3 className="h3 mt-4 mb-1">Notes</h3><div className="rich muted" style={{ fontSize: "0.875rem", whiteSpace: "pre-wrap" }}>{r.notes}</div></>}
            <div className="flex justify-end gap-2 mt-5">
              <button className="btn" onClick={() => { setViewRecipe(null); setEditRecipe({ ...RECIPE_BLANK, ...r }); }}><Pencil size={14} /> Edit</button>
              {c.missing.length > 0 && <button className="btn btn-primary" onClick={() => { setViewRecipe(null); recipeShopping(r); }}><ShoppingCart size={14} /> Add missing to list</button>}
            </div>
          </Modal>
        );
      })()}

      {shopping && (
        <Modal title="Add to the shopping list" onClose={() => setShopping(null)}>
          {shopping.length === 0 ? <p className="muted" style={{ margin: 0 }}>Your kitchen list already has everything this recipe calls for.</p> : <>
            <p className="muted" style={{ marginTop: 0, fontSize: "0.875rem" }}>Not found in your kitchen list. Untick anything you actually have.</p>
            <ul style={{ listStyle: "none", padding: 0, margin: 0 }}>{shopping.map((x, i) => (
              <li key={x.key} className="flex items-center gap-2" style={{ padding: "6px 0", borderTop: "1px solid var(--line)" }}>
                <input type="checkbox" checked={x.pick} aria-label={x.line} onChange={() => setShopping(shopping.map((y, j) => (j === i ? { ...y, pick: !y.pick } : y)))} />
                <span style={{ flex: 1 }}>{x.line}</span>
              </li>
            ))}</ul>
          </>}
          <div className="flex justify-end gap-2 mt-5">
            <button className="btn" onClick={() => setShopping(null)}>Cancel</button>
            {shopping.length > 0 && <button className="btn btn-primary" onClick={addPicked} disabled={!shopping.some((x) => x.pick)}>Add {shopping.filter((x) => x.pick).length} to list</button>}
          </div>
        </Modal>
      )}

      {editRecipe && <FormModal title={editRecipe.id ? "Edit recipe" : "Add a recipe"} fields={RECIPE_FIELDS} initial={editRecipe} onSave={saveRecipe} onClose={() => setEditRecipe(null)} />}
      {confirm && <Confirm title={`Delete ${confirm.name}?`} body="The recipe card will be gone." action="Delete recipe"
        onConfirm={() => rApi.remove(confirm.id, "Recipe deleted.")} onClose={() => setConfirm(null)} />}
    </>
  );
}
