import { useCallback, useEffect, useRef, useState } from "react";
import {
  Bold, Italic, Underline, List, ListOrdered, ListTodo, IndentIncrease, IndentDecrease, Quote, Link2, RemoveFormatting, Undo2, Redo2, X,
} from "lucide-react";
import { sanitize, toText, snippetOf, MAX_HTML } from "./doc/docHtml";
import { useDateLinks } from "./dateLinks";

/**
 * The writing area for a note: bold / italic / underline, headings, bullets, numbers, checklists, quotes and links,
 * with the same safe storage as Lab Bench's documents (only a small, clean set of HTML is ever kept).
 * It saves itself a second after you stop typing. If the note changes somewhere else (another device, the side panel)
 * while you're not typing in it, it shows the new text.
 *
 * variant "sticky": a few buttons that show while you're in it. variant "full": the whole toolbar.
 */
const BLOCKS = [["p", "Normal text"], ["h1", "Heading"], ["h2", "Subheading"], ["h3", "Small heading"]];
const mod = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent) ? "⌘" : "Ctrl+";

export default function NoteEditor({ note, api, variant = "full", autoFocus, placeholder, onStatus, saveRef }) {
  const ed = useRef(null);
  const [fmt, setFmt] = useState({});
  const [linkBox, setLinkBox] = useState(null);
  const [empty, setEmpty] = useState(!toText(note.html || "").trim());
  const dirty = useRef(false), timer = useRef(null), lastSaved = useRef(note.html || "");
  const dates = useDateLinks(ed, note);

  const status = (t) => onStatus?.(t);
  const measure = () => { const el = ed.current; if (el) setEmpty(!el.textContent.trim() && !el.querySelector("li")); };

  const save = useCallback(async () => {
    clearTimeout(timer.current);
    if (!dirty.current || !ed.current) return;
    const clean = sanitize(ed.current.innerHTML);
    if (clean.length > MAX_HTML) { status("This note is too long to save. Split it into two."); return; }
    dirty.current = false;
    lastSaved.current = clean;
    status("Saving…");
    const text = toText(clean);
    const ok = await api.update(note.id, { html: clean, text: snippetOf(text, 400), updatedAt: Date.now() });
    if (ok) status("Saved"); else { dirty.current = true; status("Couldn't save. It'll try again when you keep typing."); }
  }, [api, note.id]); // eslint-disable-line react-hooks/exhaustive-deps
  if (saveRef) saveRef.current = save;

  const changed = () => {
    dirty.current = true;
    status("Edited");
    clearTimeout(timer.current);
    timer.current = setTimeout(save, 1000);
    measure();
    dates.onInput();
  };

  // Put the text in once, then keep it in step with saves made elsewhere while this one isn't being typed in.
  useEffect(() => {
    if (!ed.current) return;
    ed.current.innerHTML = sanitize(note.html || "") || "<p><br></p>";
    lastSaved.current = note.html || "";
    try { document.execCommand("defaultParagraphSeparator", false, "p"); } catch { /* ignore */ }
    measure();
    if (autoFocus) { ed.current.focus(); placeCaretAtEnd(ed.current); }
  }, [note.id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (autoFocus && ed.current && document.activeElement !== ed.current) { ed.current.focus(); placeCaretAtEnd(ed.current); } }, [autoFocus]);
  useEffect(() => {
    const el = ed.current;
    if (!el || dirty.current || (note.html || "") === lastSaved.current) return;
    if (document.activeElement === el) return;
    el.innerHTML = sanitize(note.html || "") || "<p><br></p>";
    lastSaved.current = note.html || "";
    measure();
  }, [note.html]); // eslint-disable-line react-hooks/exhaustive-deps

  // Save when leaving the page or closing the note.
  useEffect(() => {
    const hide = () => { if (document.visibilityState === "hidden") save(); };
    document.addEventListener("visibilitychange", hide);
    return () => { document.removeEventListener("visibilitychange", hide); save(); };
  }, [save]);

  // Which formatting is on where the cursor is, for the toolbar.
  useEffect(() => {
    const h = () => {
      const sel = window.getSelection();
      if (!sel?.rangeCount || !ed.current?.contains(sel.anchorNode)) return;
      const st = (c) => { try { return document.queryCommandState(c); } catch { return false; } };
      let block = "p";
      for (let n = sel.anchorNode; n && n !== ed.current; n = n.parentNode) if (/^H[1-3]$|^BLOCKQUOTE$/.test(n.nodeName)) { block = n.nodeName.toLowerCase(); break; }
      const check = !!listAt()?.list?.matches?.('ul[data-check="true"]');
      setFmt({ bold: st("bold"), italic: st("italic"), underline: st("underline"), ul: st("insertUnorderedList") && !check, ol: st("insertOrderedList"), check, block });
    };
    document.addEventListener("selectionchange", h);
    return () => document.removeEventListener("selectionchange", h);
  }, []);

  const cmd = (c, v) => { ed.current?.focus(); document.execCommand(c, false, v); changed(); };
  const listAt = () => {
    const sel = window.getSelection();
    if (!sel?.rangeCount || !ed.current?.contains(sel.anchorNode)) return null;
    let li = sel.anchorNode;
    while (li && li !== ed.current && li.nodeName !== "LI") li = li.parentNode;
    return li && li.nodeName === "LI" ? { li, list: li.parentNode } : null;
  };
  const toggleChecklist = () => {
    ed.current?.focus();
    const at = listAt();
    if (at?.list.matches('ul[data-check="true"]')) { at.list.removeAttribute("data-check"); [...at.list.children].forEach((li) => li.removeAttribute("data-checked")); changed(); return; }
    if (!at || at.list.nodeName === "OL") document.execCommand("insertUnorderedList");
    listAt()?.list.setAttribute("data-check", "true");
    changed();
  };
  const indent = (out) => {
    const at = listAt();
    if (!at) return false;
    ed.current?.focus();
    document.execCommand(out ? "outdent" : "indent");
    const now = listAt();
    if (now && now.list.nodeName === "UL") {
      let up = now.list.parentNode;
      while (up && up !== ed.current && !/^(UL|OL)$/.test(up.nodeName)) up = up.parentNode;
      if (up?.matches?.('ul[data-check="true"]')) now.list.setAttribute("data-check", "true");
    }
    ed.current?.querySelectorAll("[style]").forEach((el) => el.removeAttribute("style"));
    changed();
    return true;
  };
  const onMouseDown = (e) => {
    const li = e.target.closest?.("li");
    if (!li || !li.parentNode?.matches?.('ul[data-check="true"]') || !ed.current?.contains(li)) return;
    const box = li.getBoundingClientRect();
    const em = parseFloat(getComputedStyle(li).fontSize) || 16;
    if (e.clientX - box.left > em * 1.5 || e.clientY - box.top > em * 1.8) return;
    e.preventDefault();
    if (li.getAttribute("data-checked") === "true") li.removeAttribute("data-checked"); else li.setAttribute("data-checked", "true");
    changed();
  };
  const setBlock = (b) => (b === "blockquote" && fmt.block === "blockquote" ? cmd("formatBlock", "<p>") : cmd("formatBlock", `<${b}>`));
  const openLink = () => {
    const sel = window.getSelection();
    if (!sel?.rangeCount || !ed.current?.contains(sel.anchorNode)) { ed.current?.focus(); return; }
    let a = sel.anchorNode; while (a && a !== ed.current && a.nodeName !== "A") a = a.parentNode;
    setLinkBox({ url: a && a.nodeName === "A" ? a.getAttribute("href") : "https://", range: sel.getRangeAt(0).cloneRange() });
  };
  const applyLink = (remove) => {
    const { url, range } = linkBox;
    setLinkBox(null);
    ed.current.focus();
    const sel = window.getSelection(); sel.removeAllRanges(); sel.addRange(range);
    if (remove) return cmd("unlink");
    const href = /^(https?:|mailto:)/i.test(url.trim()) ? url.trim() : `https://${url.trim().replace(/^\/+/, "")}`;
    if (range.collapsed) cmd("insertHTML", `<a href="${href.replace(/"/g, "&quot;").replace(/</g, "&lt;")}">${href.replace(/&/g, "&amp;").replace(/</g, "&lt;")}</a>&nbsp;`);
    else cmd("createLink", href);
  };
  const onKeyDown = (e) => {
    const m = e.metaKey || e.ctrlKey;
    if (m && e.key.toLowerCase() === "k") { e.preventDefault(); openLink(); return; }
    if (m && e.key.toLowerCase() === "s") { e.preventDefault(); save(); return; }
    if (e.key === "Tab" && !m && !e.altKey) { if (indent(e.shiftKey)) e.preventDefault(); return; }
    if (e.key === "Enter" && !e.shiftKey) {
      const from = listAt();
      if (from?.list.matches('ul[data-check="true"]')) setTimeout(() => { const at = listAt(); if (at && at.li !== from.li) { at.li.removeAttribute("data-checked"); changed(); } }, 0);
      return;
    }
    // Markdown-style shortcuts at the start of a line: "- " bullets, "1. " numbers, "# " headings, "> " quote, "[] " checklist.
    if (e.key !== " ") return;
    const sel = window.getSelection();
    if (!sel?.rangeCount || !sel.isCollapsed) return;
    let block = sel.anchorNode;
    while (block && block.parentNode !== ed.current) block = block.parentNode;
    if (!block || block.nodeType !== 1 || block.nodeName === "UL" || block.nodeName === "OL") return;
    const before = document.createRange();
    before.setStart(block, 0); before.setEnd(sel.anchorNode, sel.anchorOffset);
    const typed = before.toString();
    const to = { "-": "ul", "*": "ul", "1.": "ol", "#": "h1", "##": "h2", "###": "h3", ">": "blockquote", "[]": "check", "[ ]": "check", "[x]": "checked" }[typed];
    if (!to || block.nodeName === to.toUpperCase()) return;
    e.preventDefault();
    before.deleteContents();
    const isList = ["ul", "ol", "check", "checked"].includes(to);
    const el = document.createElement(isList ? "li" : to);
    while (block.firstChild) el.appendChild(block.firstChild);
    if (!el.textContent) el.innerHTML = "<br>";
    let wrap = el;
    if (isList) {
      wrap = document.createElement(to === "ol" ? "ol" : "ul");
      if (to === "check" || to === "checked") wrap.setAttribute("data-check", "true");
      if (to === "checked") el.setAttribute("data-checked", "true");
      wrap.appendChild(el);
    }
    block.replaceWith(wrap);
    const r = document.createRange(); r.setStart(el, 0); r.collapse(true);
    sel.removeAllRanges(); sel.addRange(r);
    changed();
  };
  const onPaste = (e) => {
    const cd = e.clipboardData;
    if (!cd) return;
    e.preventDefault();
    const h = cd.getData("text/html");
    if (h) document.execCommand("insertHTML", false, sanitize(h));
    else document.execCommand("insertText", false, cd.getData("text/plain"));
    ed.current?.querySelectorAll("[style], [class]").forEach((el) => { el.removeAttribute("style"); el.removeAttribute("class"); });
    changed();
  };
  // Links open with a click while not typing in them, or ⌘/Ctrl-click.
  const onClick = (e) => {
    const a = e.target.closest?.("a[href]");
    if (!a) dates.onClick();
    if (!a || !(e.metaKey || e.ctrlKey)) return;
    e.preventDefault();
    window.open(a.getAttribute("href"), "_blank", "noopener,noreferrer");
  };

  const tb = (label, Icon, fn, pressed) => (
    <button type="button" className="tb" aria-label={label} title={label} aria-pressed={pressed === undefined ? undefined : !!pressed}
      onMouseDown={(e) => e.preventDefault()} onClick={fn}><Icon size={variant === "sticky" ? 14 : 16} /></button>
  );
  const sticky = variant === "sticky";
  return (
    <div className={sticky ? "note-ed note-ed-sticky" : "note-ed"}>
      <div className={sticky ? "note-tools" : "doc-toolbar"} role="toolbar" aria-label="Formatting">
        {!sticky && <>
          <select className="inp tb-select" aria-label="Text style" value={/^h[1-3]$/.test(fmt.block) ? fmt.block : "p"} onMouseDown={(e) => e.stopPropagation()} onChange={(e) => setBlock(e.target.value)}>
            {BLOCKS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
          <span className="tb-sep" />
        </>}
        {tb(`Bold (${mod}B)`, Bold, () => cmd("bold"), fmt.bold)}
        {tb(`Italic (${mod}I)`, Italic, () => cmd("italic"), fmt.italic)}
        {!sticky && tb(`Underline (${mod}U)`, Underline, () => cmd("underline"), fmt.underline)}
        {!sticky && <span className="tb-sep" />}
        {tb("Bullets (type - and a space)", List, () => cmd("insertUnorderedList"), fmt.ul)}
        {!sticky && tb("Numbered list (type 1. and a space)", ListOrdered, () => cmd("insertOrderedList"), fmt.ol)}
        {tb("Checklist (type [] and a space; click a box to tick it)", ListTodo, toggleChecklist, fmt.check)}
        {!sticky && <>
          {tb("Indent (Tab)", IndentIncrease, () => indent(false))}
          {tb("Outdent (Shift+Tab)", IndentDecrease, () => indent(true))}
          {tb("Quote", Quote, () => setBlock("blockquote"), fmt.block === "blockquote")}
        </>}
        {tb(`Link (${mod}K)`, Link2, openLink)}
        {!sticky && <>
          <span className="tb-sep" />
          {tb("Clear formatting", RemoveFormatting, () => { cmd("removeFormat"); cmd("formatBlock", "<p>"); })}
          {tb(`Undo (${mod}Z)`, Undo2, () => cmd("undo"))}
          {tb("Redo", Redo2, () => cmd("redo"))}
        </>}
      </div>
      {linkBox && (
        <form className="doc-linkbox" onSubmit={(e) => { e.preventDefault(); applyLink(false); }}>
          <input className="inp" autoFocus value={linkBox.url} onChange={(e) => setLinkBox({ ...linkBox, url: e.target.value })} aria-label="Link address"
            onKeyDown={(e) => { if (e.key === "Escape") { e.preventDefault(); setLinkBox(null); ed.current?.focus(); } }} />
          <button className="btn btn-sm btn-primary" type="submit" disabled={!linkBox.url.trim() || linkBox.url.trim() === "https://"}>Add</button>
          <button className="btn btn-sm" type="button" onClick={() => applyLink(true)}>Remove</button>
          <button className="btn btn-ghost btn-sm" type="button" aria-label="Cancel" onClick={() => { setLinkBox(null); ed.current?.focus(); }}><X size={14} /></button>
        </form>
      )}
      <div ref={ed} className={`doc-body note-body${empty ? " is-empty" : ""}`} contentEditable suppressContentEditableWarning role="textbox" aria-multiline="true" aria-label="Note"
        data-placeholder={placeholder || "Write anything… Type - for bullets, [] for a checklist, # for a heading."}
        spellCheck onInput={changed} onKeyDown={onKeyDown} onPaste={onPaste} onMouseDown={onMouseDown} onClick={onClick} onBlur={() => save()} />
      {dates.popup}
    </div>
  );
}

function placeCaretAtEnd(el) {
  const r = document.createRange();
  r.selectNodeContents(el); r.collapse(false);
  const sel = window.getSelection(); sel.removeAllRanges(); sel.addRange(r);
}
