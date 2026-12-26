/* A very small PDF writer: Letter pages, Helvetica text, lines, rectangles and dots. Enough for a
   one-page report without pulling in a PDF library. Coordinates are points from the top-left. */

const W = 612, H = 792;
// Helvetica advance widths (1/1000 em) for ASCII 32–126, from the standard font metrics.
const HELV = [278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556,
  1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556,
  333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556, 556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584];
const HELV_BOLD = [278, 333, 474, 556, 556, 889, 722, 238, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 333, 333, 584, 584, 584, 611, 975, 722, 722, 722, 722, 667, 611, 778, 722, 278, 556, 722, 611, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 333, 278, 333, 584, 556, 333, 556, 611, 556, 611, 556, 333, 611, 611, 278, 278, 556, 278, 889, 611, 611, 611, 611, 389, 556, 333, 611, 556, 778, 556, 556, 500, 389, 280, 389, 584];
// Characters outside ASCII that the standard fonts' WinAnsi encoding has.
const ANSI = { "µ": 0xb5, "×": 0xd7, "÷": 0xf7, "²": 0xb2, "³": 0xb3, "°": 0xb0, "·": 0xb7, "–": 0x96, "—": 0x97, "‘": 0x91, "’": 0x92, "“": 0x93, "”": 0x94, "•": 0x95, "±": 0xb1, "é": 0xe9, "…": 0x85 };
const SWAP = { "−": "-", "β": "b", "α": "a", "≥": ">=", "≤": "<=", "→": "->" };

const enc = (s) => {
  let out = "";
  for (const ch of String(s ?? "")) {
    const t = SWAP[ch] ?? ch;
    for (const c of t) {
      const code = c.charCodeAt(0);
      // WinAnsi matches Latin-1 from 160 to 255 (accented letters, °, µ, ±…).
      out += code >= 32 && code < 127 ? c : ANSI[c] ? String.fromCharCode(ANSI[c]) : code >= 160 && code <= 255 ? c : "?";
    }
  }
  return out;
};
const esc = (s) => s.replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
const n = (v) => (Math.round(v * 100) / 100).toString();
const rgb = (hex) => {
  const h = String(hex || "#000").replace("#", "");
  const v = h.length === 3 ? h.split("").map((c) => c + c).join("") : h;
  return [0, 2, 4].map((i) => n(parseInt(v.slice(i, i + 2), 16) / 255)).join(" ");
};

export function textWidth(s, size = 10, bold = false) {
  let w = 0;
  const t = bold ? HELV_BOLD : HELV;
  for (const c of enc(s)) { const k = c.charCodeAt(0); w += k >= 32 && k < 127 ? t[k - 32] : 556; }
  return (w / 1000) * size;
}

export function createPdf() {
  const pages = [];
  let cur = null;
  const addPage = () => { cur = []; pages.push(cur); };
  addPage();
  const Y = (y) => H - y;
  const api = {
    width: W, height: H, addPage,
    /** How many pages so far, and switch to one of them (0-based) to draw on it. */
    get pageCount() { return pages.length; },
    setPage(i) { cur = pages[i]; },
    text(x, y, str, { size = 10, bold = false, italic = false, color = "#1a1a1a", align = "left" } = {}) {
      const s = enc(str);
      const dx = align === "right" ? -textWidth(str, size, bold) : align === "center" ? -textWidth(str, size, bold) / 2 : 0;
      cur.push(`BT /${italic ? (bold ? "F4" : "F3") : bold ? "F2" : "F1"} ${n(size)} Tf ${rgb(color)} rg ${n(x + dx)} ${n(Y(y))} Td (${esc(s)}) Tj ET`);
    },
    line(x1, y1, x2, y2, { w = 1, color = "#000", dash } = {}) {
      cur.push(`${n(w)} w ${rgb(color)} RG ${dash ? `[${dash.join(" ")}] 0 d` : "[] 0 d"} ${n(x1)} ${n(Y(y1))} m ${n(x2)} ${n(Y(y2))} l S`);
    },
    rect(x, y, w, h, { fill, stroke, lw = 0.5 } = {}) {
      const op = fill && stroke ? "B" : fill ? "f" : "S";
      cur.push(`${fill ? `${rgb(fill)} rg ` : ""}${stroke ? `${rgb(stroke)} RG ${n(lw)} w ` : ""}${n(x)} ${n(Y(y + h))} ${n(w)} ${n(h)} re ${op}`);
    },
    circle(x, y, r, { fill, stroke, lw = 1 } = {}) {
      const k = 0.5523 * r, cy = Y(y);
      const p = [`${n(x + r)} ${n(cy)} m`,
        `${n(x + r)} ${n(cy + k)} ${n(x + k)} ${n(cy + r)} ${n(x)} ${n(cy + r)} c`,
        `${n(x - k)} ${n(cy + r)} ${n(x - r)} ${n(cy + k)} ${n(x - r)} ${n(cy)} c`,
        `${n(x - r)} ${n(cy - k)} ${n(x - k)} ${n(cy - r)} ${n(x)} ${n(cy - r)} c`,
        `${n(x + k)} ${n(cy - r)} ${n(x + r)} ${n(cy - k)} ${n(x + r)} ${n(cy)} c`].join(" ");
      const op = fill && stroke ? "B" : fill ? "f" : "S";
      cur.push(`${fill ? `${rgb(fill)} rg ` : ""}${stroke ? `${rgb(stroke)} RG ${n(lw)} w ` : ""}[] 0 d ${p} ${op}`);
    },
    /** The finished file as bytes. */
    bytes() {
      const objs = [];
      const add = (s) => { objs.push(s); return objs.length; };
      const cat = add(""), pagesObj = add("");
      const f1 = add("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>");
      const f2 = add("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>");
      const f3 = add("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Oblique /Encoding /WinAnsiEncoding >>");
      const f4 = add("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-BoldOblique /Encoding /WinAnsiEncoding >>");
      const kids = pages.map((ops) => {
        const body = ops.join("\n");
        const c = add(`<< /Length ${body.length} >>\nstream\n${body}\nendstream`);
        return add(`<< /Type /Page /Parent ${pagesObj} 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /Font << /F1 ${f1} 0 R /F2 ${f2} 0 R /F3 ${f3} 0 R /F4 ${f4} 0 R >> >> /Contents ${c} 0 R >>`);
      });
      objs[cat - 1] = `<< /Type /Catalog /Pages ${pagesObj} 0 R >>`;
      objs[pagesObj - 1] = `<< /Type /Pages /Kids [${kids.map((k) => `${k} 0 R`).join(" ")}] /Count ${kids.length} >>`;
      let out = "%PDF-1.4\n%\xe2\xe3\xcf\xd3\n";
      const offs = [];
      objs.forEach((o, i) => { offs.push(out.length); out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
      const xref = out.length;
      out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${offs.map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("")}`;
      out += `trailer\n<< /Size ${objs.length + 1} /Root ${cat} 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
      const b = new Uint8Array(out.length);
      for (let i = 0; i < out.length; i++) b[i] = out.charCodeAt(i) & 0xff;
      return b;
    },
    save(fileName) {
      const url = URL.createObjectURL(new Blob([api.bytes()], { type: "application/pdf" }));
      const a = document.createElement("a");
      a.href = url; a.download = fileName; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
    },
  };
  return api;
}
