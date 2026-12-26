// A document as a PDF: Letter pages, headings, paragraphs, quotes and lists, with bold, italic,
// underline and links kept. Text is wrapped and flows onto as many pages as it needs.
import { createPdf, textWidth } from "./miniPdf";
import { toBlocks, fileBase } from "./docHtml";

const M = 64; // page margin, points
const STYLE = {
  // No gap between paragraphs, list items or quote lines (as in the editor); headings get a little room.
  h1: { size: 17, bold: true, before: 10, after: 2 },
  h2: { size: 13.5, bold: true, before: 8, after: 1 },
  h3: { size: 11.5, bold: true, before: 6, after: 0 },
  p: { size: 10.5, before: 0, after: 0 },
  quote: { size: 10.5, before: 0, after: 0, indent: 16, color: "#555555" },
  li: { size: 10.5, before: 0, after: 0 },
};
const LINK = "#1a5fb4";

/** Break styled runs into lines no wider than `width`. -> [[{ text, b, i, u, href, w }]] */
export function wrapRuns(runs, width, size, bold = false) {
  const lines = [[]];
  let x = 0;
  const w = (t, r) => textWidth(t, size, !!(r.b || bold));
  const push = (piece, r) => { const pw = w(piece, r); lines.at(-1).push({ ...r, text: piece, w: pw }); x += pw; };
  for (const r of runs) {
    if (r.br) { lines.push([]); x = 0; continue; }
    for (const tok of r.text.split(/(\s+)/)) {
      if (!tok) continue;
      if (/^\s+$/.test(tok)) { if (x > 0) push(" ", r); continue; }
      let word = tok;
      // A word too long for a whole line (a long link) is cut where it has to be.
      while (w(word, r) > width) {
        if (x > 0) { lines.push([]); x = 0; }
        let k = word.length;
        while (k > 1 && w(word.slice(0, k), r) > width) k--;
        push(word.slice(0, k), r); lines.push([]); x = 0; word = word.slice(k);
      }
      if (!word) continue;
      if (x + w(word, r) > width && x > 0) {
        const line = lines.at(-1);
        if (line.length && line.at(-1).text === " ") line.pop();
        lines.push([]); x = 0;
      }
      push(word, r);
    }
  }
  // Neighbouring pieces in the same style are drawn as one, so the font spaces the words itself.
  const same = (a, b) => !!a.b === !!b.b && !!a.i === !!b.i && !!a.u === !!b.u && (a.href || "") === (b.href || "");
  return lines.map((l) => {
    while (l.length && l.at(-1).text === " ") l.pop();
    return l.reduce((acc, seg) => { const last = acc.at(-1); if (last && same(last, seg)) { last.text += seg.text; last.w += seg.w; } else acc.push({ ...seg }); return acc; }, []);
  });
}

/** -> the PDF writer, ready to .save() or .bytes(). */
export function docPdf({ title, html, by, date, spacing = 1.15 }) {
  const sp = Number(spacing) > 0 ? Number(spacing) : 1.15;
  const pdf = createPdf();
  const W = pdf.width - 2 * M, bottom = pdf.height - M;
  let y = M;
  const newPage = () => { pdf.addPage(); y = M; };
  const room = (h) => { if (y + h > bottom) newPage(); };

  // Title and who / when.
  for (const line of wrapRuns([{ text: title || "Untitled document", b: true }], W, 20)) {
    room(26); pdf.text(M, y + 18, line.map((s) => s.text).join(""), { size: 20, bold: true }); y += 26;
  }
  const meta = [by, date].filter(Boolean).join(" · ");
  if (meta) { pdf.text(M, y + 10, meta, { size: 9, color: "#777777" }); y += 16; }
  pdf.line(M, y + 4, M + W, y + 4, { w: 0.6, color: "#cccccc" }); y += 18;

  const blocks = toBlocks(html);
  blocks.forEach((b, bi) => {
    const st = STYLE[b.type] || STYLE.p;
    // Headings keep a tight line height; body text follows the document's line spacing.
    const lh = st.size * (b.type.startsWith("h") ? 1.3 : 1.24 * sp);
    const indent = b.type === "li" ? (b.check ? 22 : 18) + b.depth * 18 : st.indent || 0;
    if (bi > 0) y += st.before;
    if (!b.runs.length) { y += lh; return; } // a blank line
    const lines = wrapRuns(b.runs, W - indent, st.size, st.bold);
    // Keep a heading with the first lines of what follows it.
    if (b.type.startsWith("h")) room(lh * (lines.length + 2));
    const top = y, page = pdf.pageCount;
    lines.forEach((line, li) => {
      if (y + lh > bottom) newPage();
      const base = y + st.size;
      if (li === 0 && b.type === "li" && b.check) {
        const s = st.size * 0.9, bx = M + indent - s - 6, by = base - s + 0.5;
        if (b.checked) {
          pdf.rect(bx, by, s, s, { fill: "#3d5afe" });
          pdf.line(bx + s * 0.22, by + s * 0.52, bx + s * 0.42, by + s * 0.72, { w: 1.3, color: "#ffffff" });
          pdf.line(bx + s * 0.42, by + s * 0.72, bx + s * 0.8, by + s * 0.28, { w: 1.3, color: "#ffffff" });
        } else pdf.rect(bx, by, s, s, { stroke: "#555555", lw: 0.9 });
      } else if (li === 0 && b.type === "li") {
        pdf.text(M + indent - 6, base, b.ordered ? `${b.n}.` : b.depth % 2 ? "–" : "•", { size: st.size, align: "right", color: "#333333" });
      }
      let x = M + indent;
      for (const seg of line) {
        const color = seg.href ? LINK : b.checked ? "#888888" : st.color || "#1a1a1a";
        pdf.text(x, base, seg.text, { size: st.size, bold: st.bold || !!seg.b, italic: !!seg.i || b.type === "quote", color });
        if (seg.u || seg.href) pdf.line(x, base + 1.6, x + seg.w, base + 1.6, { w: 0.5, color });
        if (b.checked) pdf.line(x, base - st.size * 0.3, x + seg.w, base - st.size * 0.3, { w: 0.5, color });
        x += seg.w;
      }
      y += lh;
    });
    if (b.type === "quote" && y > top) pdf.line(M + 4, pdf.pageCount === page ? top : M, M + 4, y - lh * 0.25, { w: 2, color: "#cfcfcf" });
    y += st.after;
  });

  // Page numbers once the page count is known.
  const n = pdf.pageCount;
  if (n > 1) for (let i = 0; i < n; i++) { pdf.setPage(i); pdf.text(pdf.width / 2, pdf.height - 30, `${i + 1} / ${n}`, { size: 8.5, color: "#888888", align: "center" }); }
  return pdf;
}

export const downloadDocPdf = (d) => docPdf(d).save(`${fileBase(d.title)}.pdf`);
