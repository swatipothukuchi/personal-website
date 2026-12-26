import { useMemo, useState } from "react";
import { themeOf } from "../lib/themes";
import { Star, ArrowRight } from "lucide-react";
import { Tile, Banner, Seg } from "../lib/ui";
import Links from "../lib/Links";
import Tasks from "../lib/Tasks";
import { pathwayFor } from "../lib/games/bio";
import { bioStreak } from "../lib/games/BioGame";
import { addDays, daysUntil, longDate, money, relDay, todayISO, ISO } from "../lib/util";
import { KINDS, calendarItems, nextDue, toneColor } from "../lib/calendar";
import { monthSummary, monthOf } from "../lib/budget";
import { SITE_NAME } from "../firebase";

const shortDay = (iso) => new Date(`${iso}T00:00:00`).toLocaleDateString(undefined, { month: "short", day: "numeric" });

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
}

export default function Overview({ s, rows, lab, go, notify }) {
  const today = todayISO();
  const { food, chores, programs, contributions, goals, home, budget, spending } = rows;
  const [span, setSpanState] = useState(() => localStorage.getItem("home:hubSpan") || "14");
  const setSpan = (v) => { setSpanState(v); localStorage.setItem("home:hubSpan", v); };
  const end = addDays(today, Number(span) - 1);
  const upcoming = useMemo(() => {
    const seen = new Set(chores.filter((c) => nextDue(c) < today).map((c) => c.id)); // overdue chores show once, under Overdue
    // one row per thing: a trip shows on its first day (or today if it's under way), a chore only its next time
    const list = calendarItems({ ...rows, lab }, today, end).filter((it) => {
      if (it.kind === "plan") return false;
      if (it.isEvent && it.multi && !it.first && it.date !== today) return false;
      if (it.kind === "chore") { if (seen.has(it.ref?.id)) return false; seen.add(it.ref?.id); }
      return true;
    });
    // late things, and food to use or buy soon
    const late = [];
    chores.forEach((c) => { const d = nextDue(c); if (d < today) late.push({ id: `late-c:${c.id}`, kind: "chore", date: d, title: c.name, sub: `Chore · ${-daysUntil(d)}d overdue`, page: "chores" }); });
    programs.forEach((p) => (p.todos || []).filter((t) => !t.done && t.due && t.due < today).forEach((t) => late.push({ id: `late-g:${t.id}`, kind: "grad", date: t.due, title: t.text, sub: `${p.school} · was due ${shortDay(t.due)}`, page: "grad" })));
    rows.worktodos.filter((t) => !t.done && t.due && t.due < today).forEach((t) => late.push({ id: `late-w:${t.id}`, kind: "work", date: t.due, title: t.text, sub: `Work · was due ${shortDay(t.due)}`, page: "work" }));
    (rows.tasks || []).forEach((t) => {
      if (t.done) return;
      if (t.due && t.due < today) late.push({ id: `late-t:${t.id}`, kind: "task", date: t.due, title: t.title, sub: `Task · was due ${shortDay(t.due)}`, page: "today" });
      (t.steps || []).filter((x) => !x.done && x.due && x.due < today).forEach((x) => late.push({ id: `late-s:${x.id}`, kind: "task", date: x.due, title: x.text, sub: `Step · ${t.title} · was due ${shortDay(x.due)}`, page: "today" }));
    });
    food.filter((f) => f.status === "have" && f.useBy && daysUntil(f.useBy) <= 2).forEach((f) => (f.useBy < today ? late : list).push({ id: `use:${f.id}`, kind: "food", date: f.useBy < today ? f.useBy : f.useBy, title: `Use up ${f.name}`, sub: f.where || "Fridge", page: "groceries" }));
    food.filter((f) => f.status === "buy" && f.buyBy && daysUntil(f.buyBy) <= 2).forEach((f) => (f.buyBy < today ? late : list).push({ id: `buy:${f.id}`, kind: "food", date: f.buyBy, title: `Buy ${f.name}`, sub: "Shopping", page: "groceries" }));
    const days = [];
    if (late.length) days.push({ key: "late", label: "Overdue", items: late.sort((a, b) => a.date.localeCompare(b.date)) });
    list.sort((a, b) => a.date.localeCompare(b.date) || (a.time || "99").localeCompare(b.time || "99"));
    list.forEach((it) => { const last = days[days.length - 1]; if (last && last.key === it.date) last.items.push(it); else days.push({ key: it.date, label: dayLabel(it.date, today), items: [it] }); });
    return days;
  }, [rows, lab, today, end, chores, programs, food]);

  const q = Number(home.quarters) || 0;
  const quartersLow = chores.some((c) => Number(c.quarters) > 0) && q <= (Number(home.quartersLow) || 0);
  const expiring = food.filter((f) => f.status === "have" && f.useBy && daysUntil(f.useBy) <= 3).length;
  const toBuy = food.filter((f) => f.status === "buy").length;
  const choresDue = chores.filter((c) => nextDue(c) <= today).length;
  const nextInterview = [
    ...programs.map((p) => ({ interviewDate: p.interviewDate, school: p.school })),
    ...(rows.events || []).filter((e) => e.kind === "Interview").map((e) => ({ interviewDate: e.start, school: e.title })),
  ].filter((p) => ISO.test(p.interviewDate || "") && daysUntil(p.interviewDate) >= 0).sort((a, b) => a.interviewDate.localeCompare(b.interviewDate))[0];
  const month = monthSummary(budget, spending, contributions, monthOf(today));
  const focus = goals.filter((g) => g.focus && g.status !== "Done");
  const myDay = rows.days.find((d) => d.date === today);
  const myDayLeft = (myDay?.items || []).filter((x) => !x.done);
  const open = (it) => go(it.page || (it.isEvent ? "calendar" : KINDS[it.kind]?.page) || "calendar");
  const count = upcoming.reduce((n, d) => n + d.items.length, 0);

  return (
    <>
      <Banner src={themeOf(rows.look).art.overview} pos={themeOf(rows.look).art.overviewPos} ratio={themeOf(rows.look).art.overviewRatio} height={150} />
      <div className="mb-5">
        <h1 className="h1">{greeting()}{SITE_NAME ? `, ${SITE_NAME}` : ""}</h1>
        <p className="muted" style={{ margin: "6px 0 0" }}>{longDate(today)}</p>
      </div>

      <div className="grid gap-3 grid-cols-2 md:grid-cols-3 xl:grid-cols-6 mb-5">
        <Tile label="Use soon" n={expiring} tone={expiring ? "warn" : undefined} sub="in the next 3 days" onClick={() => go("groceries")} />
        <Tile label="To buy" n={toBuy} sub="on the shopping list" onClick={() => go("groceries")} />
        <Tile label="Chores due" n={choresDue} tone={choresDue ? "warn" : undefined} sub="today or overdue" onClick={() => go("chores")} />
        <Tile label="Quarters" n={q} tone={quartersLow ? "warn" : undefined} sub={money(q * 0.25)} onClick={() => go("chores")} />
        <Tile label="Next interview" n={nextInterview ? relDay(nextInterview.interviewDate) : "—"} sub={nextInterview ? nextInterview.school : "none scheduled"} onClick={() => go("grad")} />
        <Tile label="Left to spend" n={money(month.left, false)} tone={month.left < 0 ? "bad" : month.left < 150 ? "warn" : "good"}
          sub={month.upcoming.length ? `by month end · next pay ${shortDay(month.upcoming[0])}` : "by month end"} onClick={() => go("money")} />
      </div>

      <div className="hub">
        <div className="hub-main">
          <section className="panel">
            <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3" style={{ borderBottom: "1px solid var(--line)" }}>
              <h2 className="h2">Coming up <span className="muted" style={{ fontWeight: 500, fontSize: "0.875rem" }}>· {count}</span></h2>
              <Seg label="How far ahead" value={span} onChange={setSpan} options={[{ value: "7", label: "Week" }, { value: "14", label: "2 weeks" }, { value: "31", label: "Month" }]} />
            </div>
            {upcoming.length === 0 ? <p className="muted px-4 py-6" style={{ margin: 0 }}>Nothing coming up. Enjoy it.</p> : (
              <div className="upcoming">
                {upcoming.map((d) => (
                  <div key={d.key} className={`up-day${d.key === "late" ? " is-late" : d.key === today ? " is-today" : ""}`}>
                    <div className="up-date">
                      {d.key === "late" ? <strong>Overdue</strong> : <><strong>{d.label}</strong><span className="muted">{shortDay(d.key)}</span></>}
                    </div>
                    <ul className="up-items">
                      {d.items.map((it) => (
                        <li key={it.id}>
                          <button className="up-item linkish" onClick={() => open(it)}>
                            <span className="up-dot" style={{ background: it.kind === "food" ? "var(--warn)" : toneColor(KINDS[it.kind]?.tone || "accent") }} />
                            <span className="up-time muted">{it.time ? clock12(it.time) : ""}</span>
                            <span className="up-text"><strong>{it.title}</strong>{it.sub && <span className="muted"> · {it.sub}</span>}</span>
                            <span className="up-kind muted">{it.kind === "food" ? "Groceries" : KINDS[it.kind]?.label}</span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            )}
          </section>
          <Tasks tasks={rows.tasks || []} api={s.tasks[1]} />
        </div>

        <div className="hub-side">
          <Links links={rows.links} saveLinks={s.links[1]} notify={notify} />
          <PlayBox games={rows.games || {}} go={go} today={today} />
          <section className="panel p-4">
            <div className="flex items-center justify-between">
              <h2 className="h2">Today's list</h2>
              <button className="btn btn-sm" onClick={() => go("day")}>My day <ArrowRight size={13} /></button>
            </div>
            {myDayLeft.length === 0
              ? <p className="muted" style={{ margin: "6px 0 0", fontSize: "0.875rem" }}>{myDay?.items?.length ? "Everything on today's list is done." : "Nothing on today's list yet."}</p>
              : <ol style={{ margin: "6px 0 0", paddingLeft: "1.2rem", fontSize: "0.875rem" }}>{myDayLeft.slice(0, 8).map((x) => <li key={x.id} style={{ padding: "2px 0" }}>{x.text}</li>)}</ol>}
          </section>
          {focus.length > 0 && (
            <section className="panel p-4">
              <h2 className="h2">Starred someday goals</h2>
              <ul style={{ listStyle: "none", padding: 0, margin: "6px 0 0" }}>{focus.map((g) => {
                const next = (g.steps || []).find((x) => !x.done);
                return <li key={g.id} style={{ padding: "4px 0", fontSize: "0.875rem" }}><Star size={12} fill="currentColor" style={{ display: "inline", color: "var(--duck)", verticalAlign: -1 }} /> <strong>{g.title}</strong>{next && <div className="muted" style={{ fontSize: "0.8125rem", paddingLeft: 16 }}>Next: {next.text}</div>}</li>;
              })}</ul>
            </section>
          )}
          {lab.linked && !lab.user && (
            <section className="panel p-4"><h2 className="h2">Work</h2><p className="muted" style={{ margin: "6px 0 0", fontSize: "0.875rem" }}>Connect Lab Bench on the <button className="linkish" style={{ color: "var(--accent)", fontWeight: 600 }} onClick={() => go("work")}>Work tab</button> to see lab deadlines here too.</p></section>
          )}
        </div>
      </div>
    </>
  );
}

function dayLabel(iso, today) {
  const n = daysUntil(iso);
  if (iso === today) return "Today";
  if (n === 1) return "Tomorrow";
  return new Date(`${iso}T00:00:00`).toLocaleDateString(undefined, { weekday: n < 7 ? "long" : "short" });
}
const clock12 = (hhmm) => { const [h, m] = hhmm.split(":").map(Number); return `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")}${h < 12 ? "a" : "p"}`; };

const fmtSecs = (x) => `${Math.floor(x / 60)}:${String(x % 60).padStart(2, "0")}`;

/** Today's puzzles at a glance; each opens its game. */
function PlayBox({ games, go, today }) {
  const open = (g, part) => { localStorage.setItem("home:game", g); if (part) localStorage.setItem("home:bioPart", part); go("games"); };
  const lily = (games.lily || {})[today];
  const bio = (games.bio || {})[today] || {};
  const path = pathwayFor(today);
  const streak = bioStreak(games.bio);
  return (
    <section className="panel p-4">
      <div className="flex items-center justify-between mb-2">
        <h2 className="h2">Today's puzzles</h2>
        {streak > 0 && <span className="muted" style={{ fontSize: "0.8125rem" }}>Bio streak: {streak} 🔥</span>}
      </div>
      <div className="play-cards">
        <button className="play-card" onClick={() => open("bio", "path")}>
          <span className="emoji" aria-hidden="true">🧬</span>
          <span style={{ flex: 1 }}><strong style={{ fontSize: "0.875rem" }}>Pathway: {path.name}</strong><br /><span className="muted">{bio.path ? `Done · ${bio.path.mistakes} mistake${bio.path.mistakes === 1 ? "" : "s"} · ${fmtSecs(bio.path.secs)}` : "Drag the genes into place"}</span></span>
          {bio.path ? <span aria-label="done">✓</span> : <ArrowRight size={14} />}
        </button>
        <button className="play-card" onClick={() => open("bio", "quiz")}>
          <span className="emoji" aria-hidden="true">🧠</span>
          <span style={{ flex: 1 }}><strong style={{ fontSize: "0.875rem" }}>Bio quiz</strong><br /><span className="muted">{bio.quiz ? `${bio.quiz.right} of ${bio.quiz.of} right` : "6 questions, with explanations"}</span></span>
          {bio.quiz ? <span aria-label="done">✓</span> : <ArrowRight size={14} />}
        </button>
        <button className="play-card" onClick={() => open("lily")}>
          <span className="emoji" aria-hidden="true">🦆</span>
          <span style={{ flex: 1 }}><strong style={{ fontSize: "0.875rem" }}>Lily pads</strong><br /><span className="muted">{lily ? `Solved in ${fmtSecs(lily.secs)}` : "Today's pond"}</span></span>
          {lily ? <span aria-label="done">✓</span> : <ArrowRight size={14} />}
        </button>
        <button className="play-card" onClick={() => open("pour")}>
          <span className="emoji" aria-hidden="true">🫙</span>
          <span style={{ flex: 1 }}><strong style={{ fontSize: "0.875rem" }}>Pour</strong><br /><span className="muted">Level {games.pour?.level || 1}</span></span>
          <ArrowRight size={14} />
        </button>
      </div>
    </section>
  );
}
