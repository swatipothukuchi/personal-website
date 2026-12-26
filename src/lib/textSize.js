// Per-browser text size. Everything in the site is sized relative to this.
export const TEXT_SIZES = [
  { key: "standard", label: "A", name: "Standard text", pct: 100 },
  { key: "large", label: "A", name: "Large text", pct: 112.5 },
  { key: "larger", label: "A", name: "Larger text", pct: 125 },
];
const KEY = "home-text-size";
export function getTextSize() {
  try { return localStorage.getItem(KEY) || "large"; } catch { return "large"; }
}
export function setTextSize(key) {
  const s = TEXT_SIZES.find((t) => t.key === key) || TEXT_SIZES[1];
  document.documentElement.style.fontSize = `${s.pct}%`;
  try { localStorage.setItem(KEY, s.key); } catch { /* private browsing */ }
  return s.key;
}
