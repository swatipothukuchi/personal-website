import { themeOf } from "../lib/themes";
import { signOut } from "firebase/auth";
import { ExternalLink, LogOut } from "lucide-react";
import { PageHead, Empty, Pill, Section, Tile } from "../lib/ui";
import { shortDate, todayISO, addDays } from "../lib/util";
import { labAuth, LAB_URL } from "../firebase";
import SignInForm from "../auth/SignIn";
import WorkTodos from "../lib/WorkTodos";
import LabWorkList from "../lib/LabWorkList";
import { labWorkItems } from "../lib/lab";

const ORDER_TONE = { Pending: "warn", Approved: "accent", Ordered: "accent", Received: "good", Declined: "bad" };
const openTodos = (p) => (p.todos || []).filter((t) => !t.done).sort((a, b) => (a.due || "9999").localeCompare(b.due || "9999"));

function LabLink({ page, children = "Open in Lab Bench" }) {
  return <a className="btn btn-sm" href={`${LAB_URL}/${page}`} target="_blank" rel="noreferrer"><ExternalLink size={13} /> {children}</a>;
}

export default function WorkPage({ s, lab, notify }) {
  const [todos, api] = s.worktodos;
  const pic = themeOf(s.look[0]).art.work;
  // A big picture beside the first blocks, when the theme has one.
  const withPic = (block) => (pic ? (
    <div className="pic-row mb-4"><div className="grid gap-4 min-w-0">{block}</div><img className="pic-side" src={pic} alt="" /></div>
  ) : <div className="grid gap-4 mb-4">{block}</div>);

  const myTodos = (
    <section className="panel p-4">
      <h2 className="h2">My work to-dos</h2>
      <p className="muted" style={{ margin: "2px 0 8px", fontSize: "0.8125rem" }}>Just for you: grouped by area, with anything that has a date pulled up into "due".</p>
      <WorkTodos todos={todos} api={api} />
    </section>
  );

  if (!lab.linked) {
    return (
      <>
        <PageHead title="Work" />
        {withPic(<>
          {myTodos}
        </>)}
      </>
    );
  }
  if (lab.user === undefined) return <p className="muted">Connecting to Lab Bench…</p>;
  if (!lab.user) {
    return (
      <>
        <PageHead title="Work" />
        <div className="grid gap-4 lg:grid-cols-2 items-start">
          <SignInForm auth={labAuth} allowSignup={false} title="Connect Lab Bench"
            blurb="Sign in with the account you use for Lab Bench. You'll see your work list day by day, and ticking things off here ticks them off in Lab Bench too." />
          {myTodos}
        </div>
      </>
    );
  }

  const today = todayISO();
  const tomorrow = addDays(today, 1);
  const items = labWorkItems(lab);
  const open = items.filter((it) => !it.done);
  const count = (f) => open.filter(f).length;
  const overdue = count((it) => it.date && it.date < today);
  const dueToday = count((it) => it.date === today);
  const dueTomorrow = count((it) => it.date === tomorrow);
  const doneWeek = items.filter((it) => it.done && it.doneOn >= addDays(today, -6)).length;
  const later = open.filter((it) => it.date > tomorrow).sort((a, b) => a.date.localeCompare(b.date));

  const projects = lab.projects.filter((p) => (p.status || "Active") === "Active");
  const orders = lab.orders.filter((o) => !["Received", "Declined"].includes(o.status))
    .sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
  const myOpen = todos.filter((t) => !t.done);
  const goList = () => document.getElementById("work-days")?.scrollIntoView({ behavior: "smooth", block: "start" });

  return (
    <>
      <PageHead title="Work">
        <a className="btn btn-primary" href={LAB_URL} target="_blank" rel="noreferrer"><ExternalLink size={15} /> Open Lab Bench</a>
        <button className="btn btn-ghost" onClick={() => signOut(labAuth)}><LogOut size={15} /> Disconnect</button>
      </PageHead>

      {lab.denied && (
        <section className="panel p-4 mb-4" style={{ borderColor: "var(--bad)" }}>
          <strong>Lab Bench didn't let this account in.</strong>
          <p className="muted" style={{ margin: "4px 0 0", fontSize: "0.875rem" }}>Make sure you signed in with the same email that's on the lab's member list.</p>
        </section>
      )}

      <div className="grid gap-3 grid-cols-2 md:grid-cols-4 mb-4">
        <Tile label="Today" n={dueToday} sub={overdue ? `+ ${overdue} overdue` : "nothing overdue"} tone={overdue ? "bad" : "lab"} onClick={goList} />
        <Tile label="Tomorrow" n={dueTomorrow} sub={new Date(tomorrow + "T00:00:00").toLocaleDateString(undefined, { weekday: "long" })} onClick={goList} />
        <Tile label="Done this week" n={doneWeek} sub="ticked in the last 7 days" tone="good" onClick={goList} />
        <Tile label="Orders open" n={orders.length} sub={orders.length ? `${orders.filter((o) => o.status === "Pending").length} waiting for approval` : "nothing waiting"} onClick={() => window.open(`${LAB_URL}/orders`, "_blank", "noreferrer")} />
      </div>

      {withPic(<section id="work-days" className="panel p-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="h2">Today and tomorrow</h2>
          <LabLink page="me">Open My space</LabLink>
        </div>
        <p className="muted" style={{ margin: "2px 0 8px", fontSize: "0.8125rem" }}>Your lab tasks, experiment steps and cell culture steps. Ticks save to Lab Bench.</p>
        <LabWorkList lab={lab} notify={notify} days={1} />
        {later.length > 0 && (
          <p className="muted" style={{ margin: "8px 0 0", fontSize: "0.8125rem" }}>
            Later: {later.length} more, next is <strong>{later[0].text}</strong> on {shortDate(later[0].date)}.
          </p>
        )}
      </section>)}

      <div className="grid gap-4 lg:grid-cols-3 items-start mb-4">
        <Section title="Experiments" count={projects.length} action={<LabLink page="projects">Open</LabLink>}>
          {projects.length === 0 ? <Empty>No active experiments.</Empty> : (
            <div className="grid">{projects.map((p, i) => {
              const all = p.todos || [];
              const done = all.filter((t) => t.done).length;
              const nextStep = openTodos(p)[0];
              return (
                <div key={p.id} className="px-4 py-3" style={i ? { borderTop: "1px solid var(--line)" } : undefined}>
                  <div className="flex items-center justify-between gap-2" style={{ fontSize: "0.875rem" }}>
                    <strong>{p.name}</strong><span className="muted" style={{ fontSize: "0.8125rem" }}>{all.length ? `${done}/${all.length}` : ""}</span>
                  </div>
                  <div className="progress wide mt-1"><span style={{ width: `${all.length ? Math.round((done / all.length) * 100) : 0}%`, background: "var(--lab)" }} /></div>
                  {nextStep && <div className="muted mt-1" style={{ fontSize: "0.8125rem" }}>Next: {nextStep.text}{nextStep.due ? ` · ${shortDate(nextStep.due)}` : ""}</div>}
                </div>
              );
            })}</div>
          )}
        </Section>

        <Section title="Orders" count={orders.length} action={<LabLink page="orders">Open</LabLink>}>
          {orders.length === 0 ? <Empty>No open orders.</Empty> : (
            <table className="t"><tbody>{orders.slice(0, 6).map((o) => (
              <tr key={o.id}>
                <td><strong>{o.qty} × {o.item}</strong>{o.neededBy && <div className="muted" style={{ fontSize: "0.8125rem" }}>needed by {shortDate(o.neededBy)}</div>}</td>
                <td className="num"><Pill tone={ORDER_TONE[o.status] || "neutral"}>{o.status}</Pill></td>
              </tr>
            ))}</tbody></table>
          )}
          {orders.length > 6 && <p className="muted px-4 pb-3" style={{ margin: 0, fontSize: "0.8125rem" }}>and {orders.length - 6} more in Lab Bench</p>}
        </Section>

        <section className="panel p-4">
          <h2 className="h2">My work to-dos <span className="muted" style={{ fontWeight: 500 }}>({myOpen.length})</span></h2>
          <p className="muted" style={{ margin: "2px 0 8px", fontSize: "0.8125rem" }}>Just for you, not in Lab Bench.</p>
          <WorkTodos todos={todos} api={api} />
        </section>
      </div>
    </>
  );
}
