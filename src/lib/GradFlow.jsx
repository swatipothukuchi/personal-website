/* Where your applications went: Applied → interview or not → how it turned out. A small hand-drawn Sankey. */
import { useLayoutEffect, useRef, useState } from "react";

const INTERVIEW = ["Interview invite", "Interview scheduled", "Interviewed"];
const OUTCOMES = [
  { id: "Accepted", tone: "good" },
  { id: "Waitlisted", tone: "warn" },
  { id: "Waiting", label: "Still waiting", tone: "lab" },
  { id: "Rejected", tone: "bad" },
  { id: "Withdrawn", tone: "muted" },
];

/** Did this program get to the interview stage? */
const hadInterview = (p) => INTERVIEW.includes(p.status || "Submitted") || !!p.interviewDate || (p.people || []).some((f) => f.picked);
const outcomeOf = (p) => (OUTCOMES.some((o) => o.id === p.status) ? p.status : "Waiting");

export function flowOf(programs) {
  const mid = [
    { id: "int", label: "Interview", tone: "info", list: programs.filter(hadInterview) },
    { id: "none", label: "No interview", tone: "muted", list: programs.filter((p) => !hadInterview(p)) },
  ].filter((m) => m.list.length);
  const ends = OUTCOMES.map((o) => ({ ...o, label: o.label || o.id, list: programs.filter((p) => outcomeOf(p) === o.id) })).filter((o) => o.list.length);
  const links = [
    ...mid.map((m) => ({ from: "applied", to: m.id, list: m.list, tone: m.tone })),
    ...mid.flatMap((m) => ends.map((e) => ({ from: m.id, to: e.id, list: m.list.filter((p) => outcomeOf(p) === e.id), tone: e.tone })).filter((l) => l.list.length)),
  ];
  return { cols: [[{ id: "applied", label: "Applied", tone: "accent", list: programs }], mid, ends], links };
}

export default function GradFlow({ programs }) {
  const wrap = useRef(null);
  const [w, setW] = useState(640);
  const [hover, setHover] = useState(null); // { x, y, title, list }
  useLayoutEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setW(el.clientWidth || 640));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  if (programs.length < 1) return null;

  const { cols, links } = flowOf(programs);
  const narrow = w < 520;
  const H = 240, NODE = 12, GAP = 14, LABEL = narrow ? 106 : 132;
  const total = programs.length;
  const scale = (H - GAP * (Math.max(...cols.map((c) => c.length)) - 1)) / total;
  const xs = [0, (w - LABEL - NODE) / 2, w - LABEL - NODE];
  const pos = {};
  cols.forEach((col, ci) => {
    const used = col.reduce((s, n) => s + n.list.length * scale, 0) + GAP * (col.length - 1);
    let y = (H - used) / 2;
    col.forEach((n) => { const h = Math.max(2, n.list.length * scale); pos[n.id] = { ...n, x: xs[ci], y, h, outY: y, inY: y, ci }; y += h + GAP; });
  });
  const bands = links.map((l) => {
    const a = pos[l.from], b = pos[l.to], t = l.list.length * scale;
    const y0 = a.outY, y1 = b.inY;
    a.outY += t; b.inY += t;
    const x0 = a.x + NODE, x1 = b.x, cx = (x0 + x1) / 2;
    return { ...l, t, d: `M${x0},${y0} C${cx},${y0} ${cx},${y1} ${x1},${y1} L${x1},${y1 + t} C${cx},${y1 + t} ${cx},${y0 + t} ${x0},${y0 + t} Z`, title: `${a.label} → ${b.label}` };
  });
  const show = (e, title, list) => {
    const r = wrap.current.getBoundingClientRect();
    setHover({ x: e.clientX - r.left, y: e.clientY - r.top, title, list });
  };

  return (
    <div ref={wrap} className="flow" onMouseLeave={() => setHover(null)}>
      <svg width={w} height={H + 8} viewBox={`0 -4 ${w} ${H + 8}`} role="img" aria-label={`Of ${total} applications: ${cols[2].map((n) => `${n.list.length} ${n.label.toLowerCase()}`).join(", ")}.`}>
        {bands.map((b) => (
          <path key={`${b.from}-${b.to}`} d={b.d} className={`flow-band ${hover?.title === b.title ? "is-on" : ""}`} style={{ "--tone": `var(--${b.tone})` }}
            onMouseMove={(e) => show(e, b.title, b.list)} />
        ))}
        {Object.values(pos).map((n) => {
          return (
            <g key={n.id} onMouseMove={(e) => show(e, n.label, n.list)}>
              <rect x={n.x} y={n.y} width={NODE} height={n.h} rx={3} style={{ fill: `var(--${n.tone})` }} />
              <rect x={n.x - 6} y={n.y - 4} width={NODE + 12} height={n.h + 8} fill="transparent" />
              <text x={n.x + NODE + 8} y={n.y + n.h / 2} dominantBaseline="middle" className="flow-label">
                <tspan className="flow-n">{n.list.length}</tspan> {n.label}
              </text>
            </g>
          );
        })}
      </svg>
      {hover && (
        <div className="flow-tip" style={{ left: Math.min(hover.x + 12, w - 200), top: hover.y + 12 }}>
          <strong>{hover.title} · {hover.list.length}</strong>
          <span className="muted">{hover.list.slice(0, 6).map((p) => p.school).join(", ")}{hover.list.length > 6 ? ` and ${hover.list.length - 6} more` : ""}</span>
        </div>
      )}
      <details className="flow-table">
        <summary>Show as a table</summary>
        <table className="t"><thead><tr><th>From</th><th>To</th><th>Programs</th></tr></thead>
          <tbody>{bands.map((b) => <tr key={b.title}><td>{pos[b.from].label}</td><td>{pos[b.to].label}</td><td>{b.list.length} · <span className="muted">{b.list.map((p) => p.school).join(", ")}</span></td></tr>)}</tbody>
        </table>
      </details>
    </div>
  );
}
