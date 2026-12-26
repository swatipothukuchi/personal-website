/* Which picture the site uses as its icon (browser tab, and the home screen when you add it). */
import { useEffect } from "react";

export const APP_ICONS = [
  { id: "peek", name: "Peeking frog", dir: "/icons", v: "?v=2", bg: "#D7C291" },
  { id: "flower", name: "Frog with a flower", dir: "/icons/flower", v: "?v=1", bg: "#F0D9A9" },
];
export const iconOf = (id) => APP_ICONS.find((i) => i.id === id) || APP_ICONS[0];

let blobUrl = "";
function setLink(rel, href, extra = {}) {
  let el = document.head.querySelector(`link[rel="${rel}"]`);
  if (!el) { el = document.createElement("link"); el.rel = rel; document.head.appendChild(el); }
  Object.entries(extra).forEach(([k, v]) => el.setAttribute(k, v));
  if (el.getAttribute("href") !== href) el.setAttribute("href", href);
}

export function applyIcon(id) {
  const ic = iconOf(id);
  const at = (f) => `${ic.dir}/${f}${ic.v}`;
  setLink("icon", at("favicon-32.png"), { type: "image/png", sizes: "32x32" });
  setLink("apple-touch-icon", at("apple-touch-icon.png"));
  if (ic.id === APP_ICONS[0].id) { setLink("manifest", "/manifest.webmanifest"); return; }
  // a copy of the app manifest that points at the other icons
  const abs = (f) => new URL(at(f), location.origin).href;
  const manifest = {
    name: "Home", short_name: "Home", description: "My day, calendar, work, groceries, chores and more.",
    start_url: new URL("/", location.origin).href, scope: new URL("/", location.origin).href, display: "standalone",
    background_color: ic.bg, theme_color: "#F5F2E9",
    icons: [
      { src: abs("icon-192.png"), sizes: "192x192", type: "image/png", purpose: "any" },
      { src: abs("icon-512.png"), sizes: "512x512", type: "image/png", purpose: "any" },
      { src: abs("icon-maskable-512.png"), sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
  if (blobUrl) URL.revokeObjectURL(blobUrl);
  blobUrl = URL.createObjectURL(new Blob([JSON.stringify(manifest)], { type: "application/manifest+json" }));
  setLink("manifest", blobUrl);
}

/** Keeps the page's icon in step with your pick. Remembers it on this device so it's right before you sign in. */
export function useAppIcon(id) {
  useEffect(() => {
    let pick = id;
    try {
      if (pick) localStorage.setItem("home:app-icon", pick);
      else pick = localStorage.getItem("home:app-icon") || "";
    } catch { /* private mode */ }
    applyIcon(pick);
  }, [id]);
}
