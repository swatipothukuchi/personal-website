/**
 * Theme presets. Colors live in styles.css under :root[data-theme="<id>"] (light and dark);
 * this file says which pictures go where and what the picker shows.
 * To add a theme: add an entry here, a color block in styles.css, and its pictures in public/art/<id>/
 * (overview, day, side, chores, work, cooking, grad, grocery, grocery2, header).
 */
const pack = (id) => ({
  overview: `/art/${id}/overview.jpg`, overviewRatio: "2 / 1", overviewPos: "center 70%", // banner on the Overview
  day: `/art/${id}/day.jpg`, dayPos: "center 82%", // My day cover: the cats under the tree
  side: `/art/${id}/side.jpg`, // the bathtub in the sidebar
  chores: `/art/${id}/chores.jpg`, // beside the laundry quarters
  work: `/art/${id}/work.jpg`, // beside today and tomorrow's work
  cooking: `/art/${id}/cooking.jpg`, // a card among the recipes
  grad: `/art/${id}/grad.jpg`, // pinned by the grad school title
  grocery: `/art/${id}/grocery.jpg`, grocery2: `/art/${id}/grocery2.jpg`, // pinned by the groceries title
  header: `/art/${id}/header.jpg`, // pinned by the calendar title
  library: `/art/${id}/library.jpg`, // the reading room behind the Notes tab
});

export const THEMES = {
  pond: {
    name: "Duck pond",
    blurb: "Sage, cream and duckling yellow",
    swatches: ["#F5F2E9", "#557A5A", "#F3D77E", "#E58A55"],
    art: pack("pond"),
    themeColor: { light: "#F5F2E9", dark: "#18211D" },
  },
  spring: {
    name: "Spring",
    blurb: "Cherry blossom pink, new leaves and lemon",
    swatches: ["#FBF4F1", "#4E7E5B", "#F4D35E", "#D9677E"],
    art: pack("spring"),
    themeColor: { light: "#FBF4F1", dark: "#221B22" },
  },
  summer: {
    name: "Summer",
    blurb: "Pool blue, sunflowers and peach",
    swatches: ["#FAF6EA", "#24707E", "#F2C14E", "#EE8A5E"],
    art: pack("summer"),
    themeColor: { light: "#FAF6EA", dark: "#14222A" },
  },
  fall: {
    name: "Fall",
    blurb: "Maple orange, pumpkin and warm tea",
    swatches: ["#F8F0E3", "#9A4A26", "#E3A33B", "#6F7A3A"],
    art: pack("fall"),
    themeColor: { light: "#F8F0E3", dark: "#211A15" },
  },
  winter: {
    name: "Winter",
    blurb: "Snowy windows, pine, holly red and warm lights",
    swatches: ["#F7F0E4", "#3D6B50", "#B5453A", "#E3B75A"],
    art: pack("winter"),
    themeColor: { light: "#F7F0E4", dark: "#1A1F2B" },
  },
};

/** "Follow the seasons": spring Mar–May, summer Jun–Aug, fall Sep–Nov, winter Dec–Feb. */
export const SEASONS = "seasons";
export const seasonNow = (d = new Date()) => ["winter", "winter", "spring", "spring", "spring", "summer", "summer", "summer", "fall", "fall", "fall", "winter"][d.getMonth()];

export const DEFAULT_THEME = "pond";
const resolve = (id) => (id === SEASONS ? seasonNow() : THEMES[id] ? id : DEFAULT_THEME);
/** The theme being shown (with "follow the seasons" turned into this season's theme). */
export const themeOf = (look) => THEMES[resolve(look?.theme)];
/** The theme actually showing (with "follow the seasons", the one for today). */
export const shownThemeOf = (look) => resolve(look?.theme);
/** What was picked, for the picker: a theme id or "seasons". */
export const themeIdOf = (look) => (look?.theme === SEASONS || THEMES[look?.theme] ? look.theme : DEFAULT_THEME);

export const MODES = [
  { key: "light", name: "Light" },
  { key: "dark", name: "Dark" },
  { key: "system", name: "Match my device" },
];
const systemDark = () => typeof window !== "undefined" && !!window.matchMedia?.("(prefers-color-scheme: dark)").matches;
/** "light", "dark" or "system" (follow the phone or computer). */
export const modeOf = (look) => (look?.mode === "light" || look?.mode === "dark" ? look.mode : "system");
/** Whether the page is dark right now. */
export const isDark = (mode) => (mode === "system" ? systemDark() : mode === "dark");

/** Light or dark, or follow the device. Remembered in this browser so the next visit opens that way. */
export function applyMode(mode) {
  const el = document.documentElement;
  if (mode === "light" || mode === "dark") el.dataset.mode = mode; else delete el.dataset.mode;
  try { if (mode === "system") localStorage.removeItem("home:mode"); else localStorage.setItem("home:mode", mode); } catch { /* private mode */ }
  paintBar();
}

// The phone's status bar colour follows the theme and whichever of light or dark is showing.
function paintBar() {
  const t = THEMES[document.documentElement.dataset.theme] || THEMES[DEFAULT_THEME];
  const forced = document.documentElement.dataset.mode;
  document.querySelectorAll('meta[name="theme-color"]').forEach((m) => {
    const dark = forced ? forced === "dark" : (m.getAttribute("media") || "").includes("dark");
    m.setAttribute("content", dark ? t.themeColor.dark : t.themeColor.light);
  });
}

/** Put the theme on the page. Remembered in this browser too, so the next visit opens in it before anything loads. */
export function applyTheme(id) {
  const shown = resolve(id);
  document.documentElement.dataset.theme = shown;
  try { localStorage.setItem("home:theme", shown); } catch { /* private mode */ }
  paintBar();
}
