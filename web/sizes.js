import { recall, remember } from "./memory.js";
import { el } from "./common.js";
import { t } from "./i18n.js";

// The lines between sections and between columns can be dragged. Each one keeps its share of the room, so it holds in any window.

const LEAST = { column: 200, row: 80 }, TOTAL = 41.6;
const clamp = (n, min, max) => Math.max(min, Math.min(max, n));

/** How tightly a section is drawn: 0 with room to spare, up to 3 when there is hardly any. The CSS says what each step gives up. */
const STEPS = 3, narrow = matchMedia("(max-width: 1060px)");
/** Tries each step until what is inside fits. If not even the last one does, you scroll. */
export function squeeze(box) {
  const part = box.parentNode, at = box.scrollTop, over = () => box.scrollHeight > box.clientHeight + 1;
  delete part.dataset.tight;
  // In a small window sections go one below the other, each as tall as it needs.
  if (!narrow.matches && box.clientHeight) for (let step = 1; step <= STEPS && over(); step++) part.dataset.tight = step;
  if (box.scrollTop !== at) box.scrollTop = at;
}
const watcher = new ResizeObserver(all => { for (const { target } of all) if (target.isConnected) squeeze(target); });

/** `widths`: what each column measures until you move it. Returns how to put everything back in place when a section comes or goes. */
export function resizable(panel, widths, dropped) {
  const stacks = [...panel.children], sizes = new Map(recall("sizes", [])), across = s => `column ${s.dataset.column}`, down = m => `row ${m.dataset.part}`;
  const parts = s => [...s.querySelectorAll(":scope > .module")], showing = s => parts(s).filter(m => !m.hidden), save = () => remember("sizes", [...sizes]);
  const grows = m => !m.matches(".fit, .some");

  function fit() {
    panel.style.gridTemplateColumns = stacks.map((s, i) => sizes.has(across(s)) ? `minmax(${LEAST.column}px, ${sizes.get(across(s))}fr)` : widths[i]).join(" ");
    for (const s of stacks) {
      const all = showing(s), any = all.length > 1 && all.some(m => sizes.has(down(m)));
      for (const m of parts(s)) {
        // Next to one you have measured, those that used to share what was left need a measure too.
        const size = any ? sizes.get(down(m)) ?? (grows(m) ? 25 : null) : null;
        m.classList.toggle("sized", size !== null);
        if (size !== null) m.style.setProperty("--size", size);
        const grip = m.querySelector(":scope > .grip");
        if (grip) grip.hidden = m === all.at(-1);
      }
    }
  }
  /** From the two boxes on each side of a line, moves it so many pixels. */
  function hold(kind, box) {
    const column = kind === "column", all = column ? stacks : showing(box.parentNode), at = all.indexOf(box), next = all[at + 1];
    if (!next) return null;
    const long = n => column ? n.offsetWidth : n.offsetHeight, name = column ? across : down, whole = column ? all.reduce((sum, n) => sum + long(n), 0) : box.parentNode.offsetHeight, unit = (column ? TOTAL : 100) / whole;
    const a = long(box), b = long(next), least = Math.min(LEAST[kind], a, b);
    return by => {
      for (const n of all) if (column || grows(n)) sizes.set(name(n), sizes.get(name(n)) ?? long(n) * unit);
      const move = clamp(by, least - a, b - least);
      sizes.set(name(box), (a + move) * unit);
      sizes.set(name(next), (b - move) * unit);
      fit();
    };
  }
  function grip(kind, box) {
    const column = kind === "column", line = el("span", `grip ${kind}`);
    line.setAttribute("role", "separator");
    line.setAttribute("aria-orientation", column ? "vertical" : "horizontal");
    line.setAttribute("aria-label", t("Change the size"));
    line.title = t("Drag to change the size. Double-click to put it back.");
    line.tabIndex = 0;
    line.onpointerdown = e => {
      const move = !e.button && hold(kind, box), from = column ? e.clientX : e.clientY;
      if (!move) return;
      e.preventDefault();
      line.setPointerCapture(e.pointerId);
      line.classList.add("held");
      let moved = false;
      line.onpointermove = m => { const by = (column ? m.clientX : m.clientY) - from; if (moved || Math.abs(by) > 2) { moved = true; move(by); } };
      line.onpointerup = line.onpointercancel = () => {
        line.onpointermove = line.onpointerup = line.onpointercancel = null;
        line.classList.remove("held");
        if (moved) { save(); dropped(); }
      };
    };
    line.ondblclick = () => { for (const n of column ? stacks : parts(box.parentNode)) sizes.delete((column ? across : down)(n)); fit(); save(); dropped(); };
    line.onkeydown = e => {
      const by = { ArrowLeft: column && -16, ArrowRight: column && 16, ArrowUp: !column && -16, ArrowDown: !column && 16 }[e.key];
      if (!by) return;
      e.preventDefault();
      hold(kind, box)?.(by);
      save();
    };
    return line;
  }
  for (const s of stacks) {
    for (const m of parts(s)) { watcher.observe(m.querySelector(":scope > div")); m.append(grip("row", m)); }
    if (s !== stacks.at(-1)) s.append(grip("column", s));
  }
  return fit;
}
