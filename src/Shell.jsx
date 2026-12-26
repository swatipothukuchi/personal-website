import { useCallback, useEffect, useState } from "react";
import { useAppIcon } from "./lib/appIcon";
import { calBridge } from "./lib/dateLinks";
import { signOut } from "firebase/auth";
import {
  Sun, NotebookPen, CalendarDays, FlaskConical, Refrigerator, CookingPot, WashingMachine, GraduationCap, PiggyBank, Sprout, Settings, LogOut, StickyNote, Music,
  Moon, Menu, X, Gamepad2,
} from "lucide-react";
import Overview from "./pages/Overview";
import { auth, CLOUD, SITE_TITLE } from "./firebase";
import { useCol, useMeta } from "./lib/store";
import { useLab } from "./lib/lab";
import { useInterviewSync } from "./lib/interviewSync";
import { useGoogleSync } from "./lib/gcal";
import { chorePauses } from "./lib/calendar";
import { applyMode, applyTheme, isDark, modeOf, themeIdOf, themeOf } from "./lib/themes";
import { BUDGET_DEFAULTS, useBudgetUpkeep } from "./lib/budget";
import { TEXT_SIZES, getTextSize, setTextSize } from "./lib/textSize";
import { Pill } from "./lib/ui";
import Today, { LOOK_DEFAULTS } from "./pages/Today";
import CalendarPage from "./pages/Calendar";
import WorkPage from "./pages/Work";
import GroceriesPage from "./pages/Groceries";
import CookingPage from "./pages/Cooking";
import ChoresPage, { HOME_DEFAULTS } from "./pages/Chores";
import GradPage from "./pages/GradSchool";
import FinancesPage, { FINANCE_DEFAULTS } from "./pages/Finances";
import SomedayPage from "./pages/Someday";
import SettingsPage from "./pages/Settings";
import NotesPage from "./pages/Notes";
import GamesPage from "./pages/Games";
import WatchMenu from "./lib/Watch";
import { LINKS_DEFAULTS } from "./lib/Links";
import { SideNote, MusicPlayer, useNotesUpkeep } from "./lib/notes";
import { useVault } from "./lib/vault";
import { boot as bootSpotify, useSpotify, toggle as toggleSpotify, resume as resumeSpotify, pause as pauseSpotify } from "./lib/spotifyPlayer";

const SPACE_DEFAULTS = { spotify: "" };
const pageFromPath = () => decodeURIComponent(window.location.pathname.replace(/^\/+|\/+$/g, "")) || "today";
function usePageRoute() {
  const [page, setPageState] = useState(pageFromPath);
  useEffect(() => {
    const onPop = () => setPageState(pageFromPath());
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);
  const setPage = useCallback((next) => {
    const path = next === "today" ? "/" : `/${next}`;
    if (window.location.pathname !== path) { window.history.pushState(null, "", path); window.scrollTo(0, 0); }
    setPageState(next);
  }, []);
  return [page, setPage];
}

const EMPTY = {};

export default function Shell({ user, notify }) {
  const [page, setPage] = usePageRoute();
  const [textSize, setTextSizeState] = useState(getTextSize);

  // Everything is loaded once here so Today and Calendar can pull from every page.
  const notesRaw = useCol("notes");
  const vaultMeta = useMeta("vault", EMPTY);
  const vault = useVault(notesRaw, vaultMeta, notify);
  const s = {
    food: useCol("food"), recipes: useCol("recipes"), meals: useCol("meals"), chores: useCol("chores"),
    programs: useCol("programs"), accounts: useCol("accounts"), contributions: useCol("contributions"),
    goals: useCol("goals"), events: useCol("events"), worktodos: useCol("worktodos"), tasks: useCol("tasks"),
    days: useCol("days"), thoughts: useCol("thoughts"), spending: useCol("spending"), moneytodos: useCol("moneytodos"), notes: vault.notes, vault: vaultMeta, space: useMeta("space", SPACE_DEFAULTS), budget: useMeta("budget", BUDGET_DEFAULTS), look: useMeta("look", LOOK_DEFAULTS),
    home: useMeta("home", HOME_DEFAULTS), finance: useMeta("finance", FINANCE_DEFAULTS), gradschool: useMeta("gradschool", EMPTY), games: useMeta("games", EMPTY), watch: useMeta("watch", EMPTY), links: useMeta("links", LINKS_DEFAULTS),
  };
  useBudgetUpkeep(s);
  const lab = useLab();
  const rows = Object.fromEntries(Object.entries(s).map(([k, v]) => [k, v[0]]));
  rows.notes = notesRaw[0]; // backups keep private notes scrambled
  const gcal = useGoogleSync(rows.events, s.events[1], CLOUD && !!rows.look.gcal, notify); // copies events to Google Calendar
  useInterviewSync(rows, lab); // interviews -> Lab Bench time off, "Potential (interviews)"
  useNotesUpkeep(s);
  // Notes: one can stay open in a panel on the right; the Notes tab opens one full size.
  const [sideId, setSideId] = useState(() => localStorage.getItem("home:sideNote") || null);
  const [fullId, setFullId] = useState(null);
  const [music, setMusicState] = useState(false);
  const spot = useSpotify();
  const sync = spot.status === "ready" || spot.status === "loading";
  useEffect(() => { bootSpotify(); }, []); // be a Spotify player of its own, if you've connected with Premium
  useEffect(() => { if (sideId) localStorage.setItem("home:sideNote", sideId); else localStorage.removeItem("home:sideNote"); }, [sideId]);
  const nt = {
    notify, fullId,
    openSide: (id) => setSideId(id),
    closeSide: () => setSideId(null),
    openFull: (id) => { setFullId(id); if (id) { if (sideId === id) setSideId(null); setPage("notes"); } },
    go: () => { setFullId(null); setPage("notes"); },
    setMusic: sync ? (on) => (on ? resumeSpotify() : pauseSpotify()) : setMusicState,
    music: sync ? spot.here : music, sync, // with the site's own player, "on" means playing (or paused) here, not just remembered
    vault,
  };
  const ctx = { s, rows, lab, go: setPage, notify, nt, gcal };
  const theme = themeIdOf(rows.look);
  useAppIcon(rows.look.appIcon);
  chorePauses.list = rows.home.chorePauses || []; calBridge.add = s.events[1].add; calBridge.events = s.events[0]; calBridge.gcalOn = gcal.on;
  useEffect(() => { applyTheme(theme); }, [theme]);
  const mode = modeOf(rows.look);
  useEffect(() => { applyMode(mode); }, [mode]);
  const [, bump] = useState(0);
  useEffect(() => { // keep the sun/moon button right when the device switches on its own
    const mq = window.matchMedia?.("(prefers-color-scheme: dark)");
    const f = () => bump((n) => n + 1);
    mq?.addEventListener?.("change", f);
    return () => mq?.removeEventListener?.("change", f);
  }, []);
  const dark = isDark(mode);
  nt.dark = dark;
  nt.setDark = (d) => s.look[1]({ mode: d ? "dark" : "light" });
  const art = themeOf(rows.look).art;

  const nav = [
    { id: "today", label: "Overview", icon: Sun },
    { id: "day", label: "My day", icon: NotebookPen },
    { id: "calendar", label: "Calendar and travel", icon: CalendarDays },
    { id: "work", label: "Work", icon: FlaskConical },
    { section: "Home" },
    { id: "groceries", label: "Groceries and fridge", icon: Refrigerator },
    { id: "cooking", label: "Recipes", icon: CookingPot },
    { id: "chores", label: "Chores and laundry", icon: WashingMachine },
    { section: "Life" },
    { id: "grad", label: "Grad school", icon: GraduationCap },
    { id: "money", label: "Finances", icon: PiggyBank },
    { id: "someday", label: "Someday list", icon: Sprout },
    { id: "notes", label: "Notes", icon: StickyNote },
    { id: "games", label: "Games", icon: Gamepad2 },
    { section: "" },
    { id: "settings", label: "Settings and look", icon: Settings },
  ];
  const current = nav.some((n) => n.id === page) ? page : "today";
  const [menu, setMenu] = useState(false);
  const goto = (id) => { if (id === "notes") setFullId(null); setPage(id); setMenu(false); };
  useEffect(() => { setMenu(false); }, [page]);
  useEffect(() => {
    if (!menu) return;
    const h = (e) => e.key === "Escape" && setMenu(false);
    window.addEventListener("keydown", h);
    document.body.style.overflow = "hidden";
    return () => { window.removeEventListener("keydown", h); document.body.style.overflow = ""; };
  }, [menu]);
  // the phone's bottom bar: the pages you open most, plus the full menu
  const TABS = [["today", "Home"], ["day", "My day"], ["notes", "Notes"], ["money", "Money"]];
  const label = nav.find((n) => n.id === current)?.label || "";
  const textSizeSeg = (
    <div className="seg" role="group" aria-label="Text size">
      {TEXT_SIZES.map((t, i) => (
        <button key={t.key} aria-pressed={textSize === t.key} title={t.name} aria-label={t.name}
          style={{ fontSize: `${0.8 + i * 0.18}rem`, fontWeight: 700, padding: "2px 10px", lineHeight: 1.4 }}
          onClick={() => setTextSizeState(setTextSize(t.key))}>{t.label}</button>
      ))}
    </div>
  );
  const toggleMusic = () => {
    if (sync && spot.track) return toggleSpotify();
    if (music) setMusicState(false); else { setMusicState(true); setFullId(null); setPage("notes"); }
  };
  const musicOn = sync ? spot.here && !spot.paused : music;
  useEffect(() => { if (current !== page) window.history.replaceState(null, "", "/"); }, [current, page]);

  const pages = {
    today: <Overview {...ctx} />,
    day: <Today {...ctx} />,
    calendar: <CalendarPage {...ctx} />,
    work: <WorkPage {...ctx} />,
    groceries: <GroceriesPage {...ctx} />,
    cooking: <CookingPage {...ctx} />,
    chores: <ChoresPage {...ctx} />,
    grad: <GradPage {...ctx} />,
    money: <FinancesPage {...ctx} />,
    someday: <SomedayPage {...ctx} />,
    notes: <NotesPage {...ctx} />,
    games: <GamesPage {...ctx} />,
    settings: <SettingsPage {...ctx} user={user} />,
  };

  return (
    <div className="md:flex" style={{ minHeight: "100vh" }}>
      <aside className="hidden md:block md:w-64 md:flex-shrink-0 p-3 md:min-h-screen"
        style={{ background: "var(--side)", borderRight: "1px solid var(--line)", borderBottom: "1px solid var(--line)" }}>
        <div className="px-2 pt-1 pb-4 hidden md:flex items-center gap-2">
          <img src="/frog.png" alt="" className="side-frog" />
          <div className="labname">{SITE_TITLE}</div>
        </div>
        <nav className="flex md:flex-col gap-1 overflow-x-auto" aria-label="Main">
          {nav.map((n, i) => n.id ? (
            <button key={n.id} className="nav" aria-current={current === n.id ? "page" : undefined} onClick={() => goto(n.id)}>
              <n.icon size={17} /> {n.label}
            </button>
          ) : <div key={`s${i}`} className="nav-section hidden md:block">{n.section}</div>)}
        </nav>
        <div className="hidden md:block pt-6"><img className="side-art" src={art.side} alt="" /></div>
      </aside>

      <main className="flex-1 min-w-0">
        <header className="app-header mobile-bar md:hidden">
          <button className="mobile-home" onClick={() => goto("today")} aria-label={`${SITE_TITLE} home`}><img src="/frog.png" alt="" /></button>
          <span className="mobile-title">{label}</span>
          <WatchMenu watch={rows.watch} saveWatch={s.watch[1]} notify={notify} className="btn btn-ghost mobile-icon" size={19} />
          <button className="btn btn-ghost mobile-icon" aria-pressed={musicOn} aria-label={musicOn ? "Pause the music" : "Music"} onClick={toggleMusic}><Music size={19} /></button>
          <button className="btn btn-ghost mobile-icon" aria-label="Open the menu" aria-expanded={menu} onClick={() => setMenu(true)}><Menu size={22} /></button>
        </header>
        <header className="app-header hidden md:flex items-center justify-between gap-3 px-4 md:px-8 py-3">
          <span className="muted" style={{ fontSize: "0.875rem" }}>
            {CLOUD ? <Pill tone="good">☁️ synced</Pill> : <Pill tone="warn">saved in this browser only</Pill>}
          </span>
          <div className="flex items-center gap-1">
            <div style={{ marginRight: 6 }}>{textSizeSeg}</div>
            <button className="btn btn-ghost" title={dark ? "Switch to light mode" : "Switch to dark mode"} aria-label={dark ? "Light mode" : "Dark mode"}
              onClick={() => s.look[1]({ mode: dark ? "light" : "dark" })}>{dark ? <Sun size={16} /> : <Moon size={16} />}</button>
            <WatchMenu watch={rows.watch} saveWatch={s.watch[1]} notify={notify} />
            <button className="btn btn-ghost" aria-pressed={musicOn} title={musicOn ? "Pause the music" : sync && spot.track ? "Play" : "Music (opens Notes)"} aria-label="Music" onClick={toggleMusic}><Music size={16} /></button>
            {CLOUD && <button className="btn btn-ghost" onClick={() => signOut(auth)}><LogOut size={16} /> Sign out</button>}
          </div>
        </header>
        <div className="page-wrap px-4 md:px-8 pb-16 pt-2" style={{ maxWidth: "80rem" }}>{pages[current]}</div>
      </main>

      <nav className="tabbar md:hidden" aria-label="Quick">
        {TABS.map(([id, name]) => {
          const n = nav.find((x) => x.id === id);
          return <button key={id} aria-current={current === id ? "page" : undefined} onClick={() => goto(id)}><n.icon size={21} /><span>{name}</span></button>;
        })}
        <button aria-expanded={menu} onClick={() => setMenu(true)} aria-current={!TABS.some(([id]) => id === current) ? "page" : undefined}><Menu size={21} /><span>More</span></button>
      </nav>

      {menu && (
        <div className="menu-sheet-wrap md:hidden" onMouseDown={(e) => e.target === e.currentTarget && setMenu(false)}>
          <div className="menu-sheet" role="dialog" aria-modal="true" aria-label="Menu">
            <div className="flex items-center justify-between gap-2 mb-2">
              <span className="flex items-center gap-2"><img src="/frog.png" alt="" style={{ width: 30 }} /><strong>{SITE_TITLE}</strong></span>
              <button className="btn btn-ghost mobile-icon" onClick={() => setMenu(false)} aria-label="Close the menu" autoFocus><X size={22} /></button>
            </div>
            {(() => {
              const groups = []; let cur = { title: "", items: [] };
              nav.forEach((n) => { if (n.id) cur.items.push(n); else { groups.push(cur); cur = { title: n.section, items: [] }; } });
              groups.push(cur);
              return groups.filter((g) => g.items.length).map((g, gi) => (
                <section key={gi} className="menu-group">
                  {g.title && <div className="nav-section">{g.title}</div>}
                  <div className="menu-grid">
                    {g.items.map((n) => (
                      <button key={n.id} className="menu-tile" aria-current={current === n.id ? "page" : undefined} onClick={() => goto(n.id)}><n.icon size={20} /><span>{n.label}</span></button>
                    ))}
                  </div>
                </section>
              ));
            })()}
            <div className="menu-tools">
              {textSizeSeg}
              <button className="btn" onClick={() => s.look[1]({ mode: dark ? "light" : "dark" })}>{dark ? <Sun size={16} /> : <Moon size={16} />} {dark ? "Light" : "Dark"}</button>
              {CLOUD ? <Pill tone="good">☁️ synced</Pill> : <Pill tone="warn">this browser only</Pill>}
              {CLOUD && <button className="btn btn-ghost" onClick={() => signOut(auth)}><LogOut size={16} /> Sign out</button>}
            </div>
          </div>
        </div>
      )}
      {sideId && <aside className="note-side" aria-label="Note on the side"><SideNote s={s} nt={nt} id={sideId} /></aside>}
      <MusicPlayer space={s.space[0]} open={music} setOpen={setMusicState} goNotes={() => { setFullId(null); setPage("notes"); }} />
    </div>
  );
}
