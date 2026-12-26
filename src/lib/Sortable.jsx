import { useEffect, useRef, useState } from "react";
import { GripVertical } from "lucide-react";

/**
 * A list you can reorder by dragging the grip, with a mouse or a finger. The grip also works from the
 * keyboard: focus it and press the up or down arrow.
 * render(item, index, { rowRef, handle, dragging }) draws one item; onReorder(newItems) saves the new order.
 */
export default function Sortable({ items, onReorder, render }) {
  const [drag, setDrag] = useState(null); // { id, order: [ids] }
  const refs = useRef({});
  const latest = useRef(null);
  latest.current = { drag, items, onReorder };

  useEffect(() => {
    if (!drag) return;
    const move = (e) => {
      const { drag: d } = latest.current;
      if (!d) return;
      e.preventDefault();
      const others = d.order.filter((id) => id !== d.id);
      let at = others.length;
      for (let i = 0; i < others.length; i++) {
        const r = refs.current[others[i]]?.getBoundingClientRect();
        if (r && e.clientY < r.top + r.height / 2) { at = i; break; }
      }
      const order = [...others.slice(0, at), d.id, ...others.slice(at)];
      if (order.join() !== d.order.join()) setDrag({ ...d, order });
    };
    const end = () => {
      const { drag: d, items: list, onReorder: save } = latest.current;
      setDrag(null);
      if (d && d.order.join() !== list.map((x) => x.id).join()) save(d.order.map((id) => list.find((x) => x.id === id)).filter(Boolean));
    };
    window.addEventListener("pointermove", move, { passive: false });
    window.addEventListener("pointerup", end);
    window.addEventListener("pointercancel", end);
    return () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", end);
      window.removeEventListener("pointercancel", end);
    };
  }, [!!drag]); // eslint-disable-line react-hooks/exhaustive-deps

  const shown = drag ? drag.order.map((id) => items.find((x) => x.id === id)).filter(Boolean) : items;
  const nudge = (i, by) => {
    const j = i + by;
    if (j < 0 || j >= items.length) return;
    const next = [...items];
    [next[i], next[j]] = [next[j], next[i]];
    onReorder(next);
  };

  return shown.map((it, i) => render(it, i, {
    dragging: drag?.id === it.id,
    rowRef: (el) => { refs.current[it.id] = el; },
    handle: items.length > 1 ? (
      <button type="button" className="grip" aria-label={`Move ${it.text || "item"} (drag, or use the arrow keys)`} title="Drag to reorder"
        onPointerDown={(e) => { if (e.button !== 0) return; e.preventDefault(); setDrag({ id: it.id, order: items.map((x) => x.id) }); }}
        onKeyDown={(e) => {
          if (e.key === "ArrowUp") { e.preventDefault(); nudge(i, -1); }
          if (e.key === "ArrowDown") { e.preventDefault(); nudge(i, 1); }
        }}>
        <GripVertical size={14} />
      </button>
    ) : <span className="grip" aria-hidden="true" style={{ visibility: "hidden" }}><GripVertical size={14} /></span>,
  }));
}
