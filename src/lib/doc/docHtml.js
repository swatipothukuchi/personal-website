// Documents are stored as a small, safe subset of HTML: paragraphs, three heading levels, quotes,
// bullet, numbered and check lists, bold / italic / underline, links and line breaks. Anything else
// (pasted from Word, Google Docs or a web page) is cleaned down to that, and nothing that could run
// code ever survives. The same structure feeds the PDF and Word exports.

const BLOCK = { P: "p", DIV: "p", H1: "h1", H2: "h2", H3: "h3", H4: "h3", H5: "h3", H6: "h3", BLOCKQUOTE: "blockquote", PRE: "p", SECTION: "p", ARTICLE: "p", HEADER: "p", FOOTER: "p", TABLE: "p", TR: "p" };
const INLINE = { STRONG: "strong", B: "strong", EM: "em", I: "em", U: "u" };
const DROP = new Set(["SCRIPT", "STYLE", "TITLE", "META", "LINK", "HEAD", "IMG", "SVG", "IFRAME", "OBJECT", "EMBED", "VIDEO", "AUDIO", "CANVAS", "TEMPLATE", "NOSCRIPT", "BUTTON", "INPUT", "SELECT", "TEXTAREA", "FORM", "MATH"]);
export const MAX_HTML = 400_000; // a database record holds about 1 MB; leave plenty of room

const safeHref = (h) => {
  const s = String(h || "").trim();
  return /^(https?:|mailto:)/i.test(s) ? s : "";
};
const parse = (html) => new DOMParser().parseFromString(`<!doctype html><body>${html || ""}</body>`, "text/html");

/** Clean any HTML down to what documents allow. -> html string */
export function sanitize(html) {
  const src = parse(html);
  const out = document.implementation.createHTMLDocument("");
  const root = out.body;
  const walk = (node, parent) => {
    for (const n of [...node.childNodes]) {
      if (n.nodeType === 3) { parent.appendChild(out.createTextNode(n.nodeValue.replace(/ /g, " ").replace(/[\r\n]+/g, " ").replace(/ {2,}/g, " ") || " ")); continue; }
      if (n.nodeType !== 1) continue;
      const tag = n.tagName;
      if (DROP.has(tag) || n.getAttribute?.("aria-hidden") === "true") continue;
      const style = (n.getAttribute("style") || "").toLowerCase();
      if (tag === "BR") { parent.appendChild(out.createElement("br")); continue; }
      if (tag === "UL" || tag === "OL") {
        const l = out.createElement(tag.toLowerCase());
        // A checklist is a bullet list marked data-check; its ticked items are marked data-checked.
        if (tag === "UL" && n.getAttribute("data-check") === "true") l.setAttribute("data-check", "true");
        // A list inside a paragraph or heading (the browser sometimes does this) is lifted out after
        // it, and whatever follows carries on in a new block of the same kind.
        if (parent !== root && parent.parentNode === root && /^(P|H1|H2|H3)$/.test(parent.tagName)) {
          root.appendChild(l); walk(n, l);
          const cont = out.createElement(parent.tagName.toLowerCase()); root.appendChild(cont); parent = cont;
          continue;
        }
        // A list directly inside a list (how browsers indent) goes inside the item before it.
        if (/^(UL|OL)$/.test(parent.tagName)) {
          let host = parent.lastElementChild;
          if (!host || host.tagName !== "LI") { host = out.createElement("li"); parent.appendChild(host); }
          if (parent.getAttribute("data-check") === "true" && tag === "UL") l.setAttribute("data-check", "true");
          host.appendChild(l); walk(n, l); continue;
        }
        parent.appendChild(l); walk(n, l); continue;
      }
      if (tag === "LI") {
        // A list item outside a list becomes a bullet.
        let host = parent;
        if (!/^(UL|OL)$/.test(parent.tagName)) { host = out.createElement("ul"); parent.appendChild(host); }
        const li = out.createElement("li");
        if (host.getAttribute("data-check") === "true" && n.getAttribute("data-checked") === "true") li.setAttribute("data-checked", "true");
        host.appendChild(li); walk(n, li); continue;
      }
      if (tag === "A") {
        const href = safeHref(n.getAttribute("href"));
        if (!href) { walk(n, parent); continue; }
        const a = out.createElement("a"); a.setAttribute("href", href); parent.appendChild(a); walk(n, a); continue;
      }
      if (BLOCK[tag]) {
        // Blocks only sit at the top level or inside a quote; elsewhere (a paragraph inside a list
        // item, say) their text joins the surrounding block, on a new line.
        if (parent === root || (parent.tagName === "BLOCKQUOTE" && tag !== "BLOCKQUOTE")) {
          const el = out.createElement(BLOCK[tag]); parent.appendChild(el); walk(n, el); continue;
        }
        if (parent.textContent.trim()) parent.appendChild(out.createElement("br"));
        walk(n, parent); continue;
      }
      if (tag === "TD" || tag === "TH") { walk(n, parent); parent.appendChild(out.createTextNode(" ")); continue; }
      // Inline formatting: tags, or styles from Google Docs / Word pastes.
      let target = parent;
      const wrap = (t) => { const el = out.createElement(t); target.appendChild(el); target = el; };
      const normalWeight = /font-weight:\s*(normal|[1-4]00)\b/.test(style);
      if ((INLINE[tag] === "strong" && !normalWeight) || /font-weight:\s*(bold|[6-9]00)\b/.test(style)) wrap("strong");
      if (INLINE[tag] === "em" || /font-style:\s*italic/.test(style)) wrap("em");
      if (INLINE[tag] === "u" || /text-decoration[^;]*underline/.test(style)) wrap("u");
      walk(n, target);
    }
  };
  walk(src.body, root);
  // Tidy: no empty inline tags, no nested blocks of the same kind.
  root.querySelectorAll("strong, em, u, a").forEach((el) => { if (!el.textContent && !el.querySelector("br")) el.remove(); });
  root.querySelectorAll("p, h1, h2, h3").forEach((el) => { if (!el.textContent.trim() && !el.querySelector("br") && el.parentNode === root) el.remove(); });
  // Loose text and inline formatting at the top level go into paragraphs.
  let loose = null;
  for (const n of [...root.childNodes]) {
    const inline = n.nodeType === 3 || /^(STRONG|EM|U|A|BR)$/.test(n.nodeName);
    if (!inline) { loose = null; continue; }
    if (!loose) {
      if (n.nodeType === 3 && !n.nodeValue.trim()) { n.remove(); continue; }
      loose = out.createElement("p"); root.insertBefore(loose, n);
    }
    loose.appendChild(n);
  }
  root.querySelectorAll(":scope > p").forEach((el) => { while (el.lastChild?.nodeName === "BR" && el.childNodes.length > 1) el.lastChild.remove(); });
  root.normalize();
  const tw = out.createTreeWalker(root, 4);
  for (let t = tw.nextNode(); t; t = tw.nextNode()) t.nodeValue = t.nodeValue.replace(/ {2,}/g, " ");
  return root.innerHTML.replace(/<p><\/p>/g, "");
}

/**
 * The document as blocks for exporting.
 * -> [{ type: "h1"|"h2"|"h3"|"p"|"quote"|"li", runs: [{ text, b, i, u, href } | { br: true }], ordered, depth, n, list, check, checked }]
 *    check: the item is in a checklist (checked: it's ticked).
 */
export function toBlocks(html) {
  const body = parse(sanitize(html)).body;
  const blocks = [];
  let listNo = 0;
  const runsOf = (node, st = {}, acc = []) => {
    for (const n of node.childNodes) {
      if (n.nodeType === 3) { if (n.nodeValue) acc.push({ text: n.nodeValue, ...st }); continue; }
      if (n.nodeType !== 1) continue;
      const t = n.tagName;
      if (t === "BR") { acc.push({ br: true }); continue; }
      if (t === "UL" || t === "OL") continue; // nested lists are their own blocks
      runsOf(n, { ...st, ...(t === "STRONG" ? { b: true } : t === "EM" ? { i: true } : t === "U" ? { u: true } : t === "A" ? { href: n.getAttribute("href") } : {}) }, acc);
    }
    return acc;
  };
  const tidy = (runs) => {
    // Trim the ends and drop a trailing line break.
    while (runs.length && (runs[0].br || !runs[0].text.trim())) runs.shift();
    while (runs.length && (runs.at(-1).br || !runs.at(-1).text.trim())) runs.pop();
    if (runs.length) { runs[0] = { ...runs[0], text: runs[0].text.replace(/^\s+/, "") }; const l = runs.length - 1; runs[l] = { ...runs[l], text: runs[l].text.replace(/\s+$/, "") }; }
    return runs;
  };
  const list = (el, depth) => {
    const id = ++listNo, ordered = el.tagName === "OL", check = el.getAttribute("data-check") === "true";
    let n = 0;
    for (const li of el.children) {
      if (li.tagName !== "LI") continue;
      blocks.push({ type: "li", ordered, depth, n: ++n, list: id, runs: tidy(runsOf(li)), ...(check ? { check: true, checked: li.getAttribute("data-checked") === "true" } : {}) });
      for (const sub of li.children) if (sub.tagName === "UL" || sub.tagName === "OL") list(sub, depth + 1);
    }
  };
  let loose = [];
  const flushLoose = () => { const r = tidy(loose); if (r.length) blocks.push({ type: "p", runs: r }); loose = []; };
  const block = (el, type) => {
    // A paragraph with line breaks stays one block; the breaks are kept as runs.
    const r = tidy(runsOf(el));
    if (r.length || type === "p") blocks.push({ type, runs: r });
  };
  for (const n of body.childNodes) {
    if (n.nodeType === 1 && /^(P|H1|H2|H3|BLOCKQUOTE)$/.test(n.tagName)) {
      flushLoose();
      if (n.tagName === "BLOCKQUOTE" && n.querySelector("p, h1, h2, h3")) { for (const c of n.children) block(c, "quote"); }
      else block(n, n.tagName === "BLOCKQUOTE" ? "quote" : n.tagName.toLowerCase());
    } else if (n.nodeType === 1 && (n.tagName === "UL" || n.tagName === "OL")) { flushLoose(); list(n, 0); }
    else if (n.nodeType === 1 && n.tagName === "BR") flushLoose();
    else loose.push(...(n.nodeType === 3 ? [{ text: n.nodeValue }] : runsOf({ childNodes: [n] })));
  }
  flushLoose();
  // Empty paragraphs are blank lines the writer put in on purpose; only drop them at the very start and end.
  while (blocks.length && !blocks[0].runs.length) blocks.shift();
  while (blocks.length && !blocks.at(-1).runs.length) blocks.pop();
  return blocks;
}

/** Plain text: blank lines between blocks, bullets and numbers kept. */
export function toText(html) {
  return toBlocks(html).map((b) => {
    const t = b.runs.map((r) => (r.br ? "\n" : r.text)).join("");
    return b.type === "li" ? `${"  ".repeat(b.depth)}${b.check ? (b.checked ? "[x]" : "[ ]") : b.ordered ? `${b.n}.` : "•"} ${t}` : t;
  }).join("\n").replace(/\n{3,}/g, "\n\n").trim();
}

export const wordCount = (text) => (String(text || "").match(/[\p{L}\p{N}][\p{L}\p{N}'’.-]*/gu) || []).length;

/** A short preview for the documents list. */
export const snippetOf = (text, n = 160) => { const s = String(text || "").replace(/\s+/g, " ").trim(); return s.length > n ? `${s.slice(0, n - 1)}…` : s; };

/** A safe file name from a title. */
export const fileBase = (title) => (String(title || "").replace(/[\\/:*?"<>|\r\n]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 80) || "Document");

/** Line spacing choices for a document (multiples of a single line). */
export const SPACINGS = [["1", "Single"], ["1.15", "1.15"], ["1.5", "1.5"], ["2", "Double"]];
export const spacingOf = (v) => (SPACINGS.some(([k]) => k === String(v)) ? String(v) : "1.15");
