import { arrange, share } from "./arrange.js";
import { ask } from "./ask.js";
import { el, icon } from "./common.js";
import { harbour } from "./harbour.js";
import { t } from "./i18n.js";
import { recall, remember } from "./memory.js";
import { resizable } from "./sizes.js";

// To do: your own lists. On its page they are split like a terminal, side by side and one below the other, with all of them in a bar at
// the bottom, the minimized ones too. In the Panel, in the floating window and with N there is a small version, one list at a time.

const LEFT = "todoList", DONE = "todoDone";
const still = matchMedia("(prefers-reduced-motion: reduce)"), narrow = matchMedia("(max-width: 1060px)");
/** What you have half written in each list. It is the same wherever you write. */
const drafts = new Map();

export function lists({ act, dropped, options }) {
  const minis = new Set();
  let columns = [], drag = null, wanted = null;
  const all = () => columns.flatMap(c => c.lists), open = () => columns.map(c => ({ id: c.id, lists: c.lists.filter(l => !l.away) })).filter(c => c.lists.length), send = (what, more) => act("todo", { do: what, ...more }), left = list => list.items.filter(i => !i.done).length, nameOf = list => list.name || t("Unnamed");

  function tool(name, label, key, action, cls = "") {
    const b = el("button", `tool ${cls}`, icon(name));
    b.type = "button";
    b.title = label;
    b.setAttribute("aria-label", label);
    b.dataset.key = key;
    b.onclick = action;
    return b;
  }
  const fit = field => { field.style.height = "auto"; if (field.scrollHeight) field.style.height = `${field.scrollHeight}px`; };
  /** Enter is done; with Shift, another line. */
  const enter = (field, action) => { field.onkeydown = e => { if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); action(); } }; };

  // One thing to do

  function row(item, moves) {
    const tick = el("button", "tick", icon("done")), words = el("button", "words", item.text), li = el("li", item.done ? "done" : "", tick, words, tool("close", t("Delete"), `fuera ${item.id}`, () => send("drop", { id: item.id }), "closes"));
    tick.type = words.type = "button";
    tick.setAttribute("role", "checkbox");
    tick.setAttribute("aria-checked", !!item.done);
    tick.setAttribute("aria-label", item.text);
    tick.dataset.key = `hecho ${item.id}`;
    // You see it ticked before it leaves. Until then, another click takes it back.
    tick.onclick = () => {
      const on = li.classList.toggle("done");
      tick.setAttribute("aria-checked", on);
      clearTimeout(li.wait);
      if (on !== !!item.done) li.wait = setTimeout(() => send("tick", { id: item.id, on }), still.matches ? 0 : 280);
    };
    words.title = t("Change it");
    words.dataset.key = `palabras ${item.id}`;
    words.onclick = () => change(li, words, item);
    li.item = item.id;
    if (moves) {
      li.draggable = true;
      li.ondragstart = e => { drag = { item: item.id }; e.stopPropagation(); e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", item.text); li.classList.add("held"); };
      li.ondragend = () => { drag = null; li.classList.remove("held"); };
    }
    return li;
  }
  /** Changed right where it is. Escape leaves it as it was, and leaving it blank deletes it. */
  function change(li, words, item) {
    const field = el("textarea", "words");
    let over = false;
    const finish = keep => {
      if (over) return;
      over = true;
      const text = field.value.trim(), changed = keep && text !== item.text;
      words.textContent = changed && text ? text : item.text;
      field.replaceWith(words);
      li.draggable = !!li.ondragstart;
      if (changed) send(text ? "edit" : "drop", { id: item.id, text });
      else refresh();
    };
    field.value = item.text;
    field.maxLength = 4000;
    field.rows = 1;
    field.setAttribute("aria-label", t("Change it"));
    li.draggable = false;
    words.replaceWith(field);
    field.oninput = () => fit(field);
    field.onblur = () => finish(true);
    enter(field, () => finish(true));
    field.addEventListener("keydown", e => { if (e.key === "Escape") { e.stopPropagation(); e.preventDefault(); finish(false); } });
    fit(field);
    field.focus();
    field.setSelectionRange(field.value.length, field.value.length);
  }
  /** While you are changing one, the list waits. */
  function show(ul, list, items, moves) {
    const text = JSON.stringify([items, t("Delete")]);
    if (ul.shown === text || ul.querySelector("textarea")) return;
    ul.shown = text;
    const name = ul.contains(ul.ownerDocument.activeElement) ? ul.ownerDocument.activeElement.dataset.key : null;
    ul.replaceChildren(...items.map(i => row(i, moves)));
    if (name) [...ul.querySelectorAll("[data-key]")].find(n => n.dataset.key === name)?.focus({ preventScroll: true });
  }
  const SOFT = "cubic-bezier(.2, .8, .2, 1)";
  /** Makes a change in a list and moves everything from where it was to where it is. What is new comes in, and what is gone fades where it was. */
  function glide(body, change) {
    if (still.matches || document.hidden || !body.isConnected) return change();
    const key = n => n.item ? `${n.item} ${!!n.closest(".over")}` : n.className.split(" ")[0], spots = () => {
      const out = body.getBoundingClientRect();
      return new Map([...body.querySelectorAll("li, .add, .over")].filter(n => n.offsetHeight && !n.closest(".leaving")).map(n => { const r = n.getBoundingClientRect(); return [key(n), { n, x: r.left - out.left, y: r.top - out.top + body.scrollTop, w: r.width }]; }));
    };
    const before = spots();
    change();
    const after = spots(), by = k => before.has(k) && after.has(k) ? before.get(k).y - after.get(k).y : 0, below = by("over");
    for (const [k, { n }] of after) {
      const inside = n.item && n.closest(".over"), move = by(k) - (inside ? below : 0);
      if (!before.has(k)) n.animate({ opacity: [0, 1], translate: ["0 -7px", "0 0"] }, { duration: 220, easing: SOFT }); else if (Math.abs(move) > .5) n.animate({ translate: [`0 ${move}px`, "0 0"] }, { duration: 220, easing: SOFT });
    }
    for (const [k, { n, x, y, w }] of before) if (!after.has(k) && n.item) {
      const copy = el("ul", "todos leaving", n);
      copy.setAttribute("aria-hidden", "true");
      Object.assign(copy.style, { left: `${x}px`, top: `${y}px`, width: `${w}px` });
      body.append(copy);
      copy.animate({ opacity: [1, 0], translate: ["0 0", "10px 0"] }, { duration: 170, easing: "ease-out", fill: "forwards" });
      setTimeout(() => copy.remove(), 170);
    }
  }
  function writer(target) {
    const field = el("textarea", "words"), root = el("div", "add", el("span", "tick", "+"), field);
    field.rows = 1;
    field.maxLength = 4000;
    field.oninput = () => { drafts.set(target(), field.value); fit(field); };
    enter(field, async () => {
      const id = target(), text = field.value.trim();
      if (!text) return;
      field.value = "";
      drafts.delete(id);
      fit(field);
      // If it could not be, what you wrote is still there.
      if (!await send("add", { list: id, text })) { drafts.set(id, text); refresh(); }
    });
    const update = () => {
      field.placeholder = t("Add something");
      field.setAttribute("aria-label", field.placeholder);
      const own = drafts.get(target()) ?? "";
      if (field.value !== own) { field.value = own; fit(field); }
    };
    return { root, field, update };
  }

  // The page: each list, a pane

  const panes = new Map(), board = el("div", "panel todo"), dock = el("nav", "dock"), ghost = el("div", "ghost"), page = el("div", "desk", board, ghost, dock);
  let order = null;
  function pane(id) {
    const name = el("input"), count = el("span"), open = el("ul", "todos"), done = el("ul", "todos"), write = writer(() => id), opener = el("button", "opener"), clear = el("button", "link"), over = el("div", "over", el("div", "", opener, clear), el("div", "hold", done)), body = el("div", "", open, write.root, over);
    let list = null;
    const rename = () => { if (list && name.value.trim() !== list.name) send("rename", { list: id, name: name.value }); };
    name.type = "text";
    name.maxLength = 60;
    name.onblur = () => { head.draggable = true; rename(); };
    name.onfocus = () => { head.draggable = false; };
    name.onkeydown = e => { if (e.key === "Enter" && !e.isComposing) { e.preventDefault(); write.field.focus(); } if (e.key === "Escape") { e.stopPropagation(); name.value = list.name; name.blur(); } };
    clear.type = "button";
    clear.onclick = async () => { if (await ask({ title: t("Delete what is done?"), text: t("It can’t be undone."), yes: t("Delete") })) send("clear", { list: id }); };
    opener.type = "button";
    opener.append(el("span"), icon("next"));
    /** What is done stays put away until you want to see it. Each list remembers. */
    const reveal = on => { over.classList.toggle("open", on); over.lastChild.inert = !on; clear.hidden = !on; opener.setAttribute("aria-expanded", on); };
    opener.onclick = () => { const on = !over.classList.contains("open"); reveal(on); localStorage.setItem(DONE, JSON.stringify([...recall(DONE, []).filter(x => x !== id), ...on ? [id] : []])); };
    reveal(recall(DONE, []).includes(id));
    let last = null;
    const tools = el("span", "tools"), head = el("h2", "", name, count, tools), root = el("section", "module", head, body);
    root.dataset.part = `todo ${id}`;
    head.draggable = true;
    head.ondragstart = e => lift(e, list);
    head.ondragend = settle;
    // Things fall between the two you point at.
    const next = e => [...open.children].find(li => { const r = li.getBoundingClientRect(); return e.clientY < r.top + r.height / 2; });
    root.ondragover = e => { if (drag?.item) { e.preventDefault(); mark(next(e) ?? write.root); } };
    root.ondragleave = e => { if (!root.contains(e.relatedTarget)) mark(null); };
    root.ondrop = e => {
      if (!drag?.item) return;
      e.preventDefault();
      const { item } = drag, before = next(e)?.item;
      drag = null;
      mark(null);
      if (before === item) return;
      send("move", { id: item, list: id, before });
      dropped();
    };
    // A click on the empty part is to write.
    body.onclick = e => { if (e.target === body) write.field.focus(); };
    return { root, name, write, update(now) {
      list = now;
      const gone = list.items.filter(i => i.done).sort((a, b) => b.done - a.done);
      if (page.ownerDocument.activeElement !== name) name.value = list.name;
      name.placeholder = t("Name of the list");
      name.setAttribute("aria-label", name.placeholder);
      count.textContent = left(list) || "";
      if (tools.lang !== t("New list")) {
        tools.lang = t("New list");
        const more = tool("plus", t("New list"), `nueva ${id}`, () => { wanted = "new"; send("open", { beside: id }).then(ok => { if (!ok) wanted = null; }); }, "more");
        more.append(el("span", "", t("New list")));
        tools.replaceChildren(more, tool("close", t("Minimize"), `cierra ${id}`, () => fold(id), "closes"));
      }
      const x = tools.lastChild;
      x.title = blank(list) ? t("Delete the list") : t("Minimize");
      x.setAttribute("aria-label", x.title);
      const change = () => {
        show(open, list, list.items.filter(i => !i.done), true);
        show(done, list, gone, false);
        opener.firstChild.textContent = t("Done ({0})", gone.length);
        clear.textContent = t("Delete them");
        over.hidden = !gone.length;
      }, text = JSON.stringify(list.items);
      if (last !== null && last !== text) glide(body, change); else change();
      last = text;
      write.update();
    } };
  }
  const mark = li => { for (const n of page.querySelectorAll(".here")) if (n !== li) n.classList.remove("here"); li?.classList.add("here"); };

  // Moving a list around: the rest make room for it as you go, and what you see is how it will stay. What counts is where each one was
  // when you picked it up, not where it is now, so nothing dances under the pointer.

  let spots0 = null, plan = null, landing = null;
  const shape = now => JSON.stringify(narrow.matches ? now.flatMap(c => c.lists.map(l => l.id)) : now.map(c => c.lists.map(l => l.id)));
  /** Only what is on the page, with the one in your hand as if it were. */
  const onPage = (now, held) => now.map(c => ({ id: c.id, lists: c.lists.filter(l => !l.away || l.id === held) })).filter(c => c.lists.length);
  function lift(e, list) {
    const chip = el("div", "in-hand", nameOf(list), left(list) > 0 && el("small", "", String(left(list))));
    drag = { list: list.id };
    e.dataTransfer.effectAllowed = "move";
    e.dataTransfer.setData("text/plain", nameOf(list));
    document.body.append(chip);
    e.dataTransfer.setDragImage(chip, 18, 18);
    // If the page changes at once, some browsers let go of it.
    setTimeout(() => { chip.remove(); if (drag?.list !== list.id) return; if (landing) thaw(); freeze(); panes.get(list.id)?.root.classList.add("held"); });
  }
  /** Where each list is right now. */
  function places() {
    const out = board.getBoundingClientRect();
    return new Map([...panes].filter(([, { root }]) => root.isConnected).map(([id, { root }]) => { const r = root.getBoundingClientRect(); return [id, { x: r.left - out.left + board.scrollLeft, y: r.top - out.top + board.scrollTop, w: r.width, h: r.height }]; }));
  }
  /** After any change of layout, each list goes from where it was to where it is. The new ones come in, out of the bar if they were there. */
  function travel(before, origin) {
    if (still.matches || narrow.matches || document.hidden || !page.isConnected) return;
    const after = places();
    for (const [id, r] of after) if (!before.has(id)) {
      const from = origin.get(id), out = board.getBoundingClientRect(), x = from && from.left + from.width / 2 - out.left - r.x - r.w / 2, y = from && from.top + from.height / 2 - out.top - r.y - r.h / 2;
      panes.get(id).root.animate(from ? { transform: [`translate(${x}px, ${y}px) scale(${from.width / r.w}, ${from.height / r.h})`, "none"], opacity: [.4, 1] } : { opacity: [0, 1], transform: ["scale(.97)", "none"] }, { duration: 260, easing: SOFT });
    }
    if (![...after].some(([id, r]) => { const was = before.get(id); return was && ["x", "y", "w", "h"].some(k => Math.abs(was[k] - r[k]) > 1); })) return;
    put(new Map([...after].map(([id, r]) => [id, before.get(id) ?? r])));
    board.classList.add("moving");
    void board.offsetWidth;
    put(after);
    landing = setTimeout(thaw, 200);
  }
  function freeze() {
    spots0 = places();
    if (narrow.matches || !panes.size) return;
    put(spots0);
    board.classList.add("moving");
  }
  function put(spots) { if (!narrow.matches) for (const [id, { root }] of panes) { const r = spots.get(id); if (r) Object.assign(root.style, { left: `${r.x}px`, top: `${r.y}px`, width: `${r.w}px`, height: `${r.h}px` }); } }
  function thaw() {
    clearTimeout(landing);
    landing = spots0 = plan = null;
    board.classList.remove("moving");
    ghost.classList.remove("on");
    for (const { root } of panes.values()) { root.classList.remove("held"); for (const k of ["left", "top", "width", "height"]) root.style[k] = ""; }
  }
  /** You let go. If it was not over a place, everything goes back to its own. */
  function settle() {
    drag = null;
    if (landing || !spots0) return;
    aim(null);
    landing = setTimeout(thaw, 190);
  }
  /** How much each one would measure, with the same rules as sizes.js. */
  function measure(now) {
    const sizes = new Map(recall("sizes", [])), spots = new Map(), widths = share(now.map(c => sizes.get(`column todo ${c.id}`) ?? 41.6 / now.length), board.clientWidth, 200);
    let x = 0;
    now.forEach((c, i) => {
      const own = c.lists.map(l => sizes.get(`row todo ${l.id}`)), any = c.lists.length > 1 && own.some(n => n !== undefined);
      let y = 0;
      share(own.map(n => any ? n ?? 25 : 1), board.clientHeight, any ? 40 : 0).forEach((h, k) => { spots.set(c.lists[k].id, { x, y, w: widths[i], h }); y += h; });
      x += widths[i];
    });
    return spots;
  }
  /** What letting go of it here would do. Null if nothing would change. */
  function guess(e) {
    const out = board.getBoundingClientRect(), x = e.clientX - out.left + board.scrollLeft, y = e.clientY - out.top + board.scrollTop, own = drag.list, away = all().find(l => l.id === own)?.away;
    if (!spots0.size) return { alone: true };
    const [by, r] = [...spots0].find(([, r]) => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h) ?? [];
    if (!by) return null;
    const before = shape(onPage(columns)), far = { left: (x - r.x) / r.w, right: 1 - (x - r.x) / r.w, above: (y - r.y) / r.h, below: 1 - (y - r.y) / r.h };
    const sides = Object.keys(far).filter(s => !narrow.matches || s === "above" || s === "below").sort((a, b) => far[a] - far[b]).map(side => { const now = arrange(columns, own, by, side); return now && { by, side, now: onPage(now, own) }; }).filter(p => p && shape(p.now) !== before);
    const near = sides.find(p => far[p.side] < .28);
    if (near || away) return near ?? sides[0] ?? null;
    return by === own ? null : { by, side: "swap", now: onPage(arrange(columns, own, by, "swap")) };
  }
  function aim(to) {
    const key = to && `${to.by} ${to.side}`;
    if (plan?.key === key || !plan && !to) return;
    plan = to && { ...to, key };
    ghost.classList.toggle("on", !!to);
    if (!to) return put(spots0);
    let r = { x: 0, y: 0, w: board.clientWidth, h: board.clientHeight };
    if (narrow.matches && to.by) { const { x, y, w, h } = spots0.get(to.by); r = { x, y: to.side === "below" ? y + h / 2 : y, w, h: to.side === "swap" ? h : h / 2 }; } else if (to.now) { const spots = measure(to.now); put(spots); r = spots.get(drag.list); }
    Object.assign(ghost.style, { left: `${r.x - board.scrollLeft}px`, top: `${r.y - board.scrollTop}px`, width: `${r.w}px`, height: `${r.h}px` });
  }
  board.ondragover = e => { if (!drag?.list || !spots0) return; e.preventDefault(); aim(guess(e)); };
  board.ondragleave = e => { if (drag?.list && spots0 && !board.contains(e.relatedTarget)) aim(null); };
  board.ondrop = e => {
    if (!drag?.list || !spots0) return;
    e.preventDefault();
    const { list } = drag, to = plan;
    if (!to) return;
    drag = null;
    // It stays as you see it until the central says it is done.
    landing = setTimeout(thaw, 1500);
    (to.alone ? send("fold", { list, on: false }) : send("place", { list, by: to.by, side: to.side })).then(ok => { if (!ok) thaw(); });
    dropped();
  };
  const seat = id => [...dock.children].find(b => b.dataset.key === `barra ${id}`)?.firstChild;
  /** Nothing written, not even half way: there is nothing to keep. */
  const blank = list => !list.items.length && !drafts.get(list.id)?.trim();
  /** Minimizes it: it goes down to its name in the bar. An empty one just goes. */
  async function fold(id) {
    const list = all().find(l => l.id === id);
    if (!list) return;
    if (blank(list)) return remove(list);
    const root = panes.get(id)?.root, to = seat(id)?.getBoundingClientRect(), from = root?.getBoundingClientRect();
    const going = to && !still.matches && root.animate({ transform: ["none", `translate(${to.left + to.width / 2 - from.left - from.width / 2}px, ${to.top + to.height / 2 - from.top - from.height / 2}px) scale(${to.width / from.width}, ${to.height / from.height})`], opacity: [1, .5] }, { duration: 260, easing: "cubic-bezier(.5, 0, .7, .3)", fill: "forwards" });
    if (going) { root.classList.add("going"); await new Promise(r => setTimeout(r, 250)); }
    if (await send("fold", { list: id, on: true })) return;
    going?.cancel?.();
    root?.classList.remove("going");
  }
  /** Brings it back where it was. If it is already there, you can write in it. */
  function unfold(list) {
    if (list.away) { wanted = list.id; send("fold", { list: list.id, on: false }).then(ok => { if (!ok) wanted = null; }); } else reach(list.id);
  }
  function reach(id) { const p = panes.get(id); p?.root.scrollIntoView({ block: "nearest" }); p?.write.field.focus({ preventScroll: true }); }
  async function remove(list) {
    const n = list.items.length;
    const root = panes.get(list.id)?.root;
    if (n && !await ask({ title: t("Delete “{0}”?", nameOf(list)), text: n === 1 ? t("It has one thing written down. It can’t be undone.") : t("It has {0} things written down. It can’t be undone.", n), yes: t("Delete") })) return;
    const going = !still.matches && root?.animate({ opacity: [1, 0], transform: ["none", "scale(.96)"] }, { duration: 140, easing: "ease-in", fill: "forwards" });
    if (going) await new Promise(r => setTimeout(r, 130));
    if (!await send("close", { list: list.id })) return going?.cancel?.();
    drafts.delete(list.id);
    // The measures of what is no longer there are not kept.
    const sizes = recall("sizes", []), names = new Set([`row todo ${list.id}`, ...columns.filter(c => c.lists.every(l => l.id === list.id)).map(c => `column todo ${c.id}`)]);
    if (sizes.some(([name]) => names.has(name))) remember("sizes", sizes.filter(([name]) => !names.has(name)));
  }

  // The bar at the bottom: every list, each one a small copy of itself. First the ones on the page, with a dot; then the minimized ones.

  let gone = null;
  /** The first things on it, one line each, as long as what they say. */
  const copyOf = l => el("span", "paper", [...l.items].sort((a, b) => !!a.done - !!b.done).slice(0, 6).map(i => { const line = el("i", i.done ? "done" : ""); line.style.setProperty("--w", `${Math.min(100, 30 + i.text.length * 2.2)}%`); return line; }), left(l) > 0 && el("small", "", String(left(l))));
  function drawDock() {
    const lined = [...all().filter(l => !l.away), ...all().filter(l => l.away)], text = JSON.stringify([lined.map(l => [l.id, l.name, l.away, l.items.map(i => [i.text.length, !!i.done])]), t("Unnamed"), t("Your lists")]);
    if (dock.shown === text) return;
    dock.shown = text;
    const name = dock.contains(document.activeElement) ? document.activeElement.dataset.key : null, at = dock.scrollLeft;
    dock.setAttribute("aria-label", t("Your lists"));
    dock.hidden = !lined.length;
    const was = new Map([...dock.children].filter(b => b.dataset.key).map(b => [b.dataset.key, b.getBoundingClientRect()])), wide = dock.offsetWidth;
    dock.replaceChildren(...lined.flatMap((l, k) => {
      const b = el("button", l.away ? "away" : "", copyOf(l), el("span", "cut", nameOf(l))), find = () => all().find(x => x.id === l.id);
      b.type = "button";
      b.title = l.away ? t("Minimized. Click to bring it back.") : nameOf(l);
      b.setAttribute("aria-expanded", !l.away);
      b.dataset.key = `barra ${l.id}`;
      b.onclick = () => unfold(find());
      b.oncontextmenu = e => {
        e.preventDefault();
        e.stopPropagation();
        const r = b.getBoundingClientRect(), list = find();
        options(nameOf(list), [list.away ? [t("Bring it back"), "grow", () => unfold(list)] : !blank(list) && [t("Minimize"), "minimize", () => fold(list.id), "closes"], [t("Delete the list"), "bin", () => remove(find() ?? list), "closes"]], r.left, r.top - 10, true);
      };
      b.draggable = true;
      b.ondragstart = e => lift(e, l);
      b.ondragend = settle;
      // Something to do can be left on any of them, minimized or not.
      b.ondragover = e => { if (drag?.item) { e.preventDefault(); mark(b); } };
      b.ondragleave = () => mark(null);
      b.ondrop = e => { if (!drag?.item) return; e.preventDefault(); e.stopPropagation(); const { item } = drag; drag = null; mark(null); send("move", { id: item, list: l.id }); dropped(); };
      // It lands with a small jump.
      if (l.away && gone && !gone.has(l.id) && was.has(b.dataset.key) && !still.matches) b.firstChild.animate({ translate: ["0 0", "0 -11px", "0 0", "0 -4px", "0 0"] }, { duration: 420, easing: "ease-in-out" });
      return l.away && k && !lined[k - 1].away ? [el("span", "split"), b] : [b];
    }));
    gone = new Set(lined.filter(l => l.away).map(l => l.id));
    room();
    dock.scrollLeft = at;
    if (was.size && !still.matches && !dock.matches(".wide")) {
      for (const b of dock.children) { const old = was.get(b.dataset.key), r = b.getBoundingClientRect(); if (!old) b.animate({ opacity: [0, 1], scale: [.6, 1] }, { duration: 220, easing: SOFT }); else if (Math.abs(old.left - r.left) > 1) b.animate({ translate: [`${old.left - r.left}px 0`, "0 0"] }, { duration: 240, easing: SOFT }); }
      if (wide !== dock.offsetWidth) dock.animate({ width: [`${wide}px`, `${dock.offsetWidth}px`] }, { duration: 240, easing: SOFT });
    }
    if (name) [...dock.children].find(b => b.dataset.key === name)?.focus({ preventScroll: true });
  }
  /** With more than fit, it scrolls and nothing grows. */
  function room() { dock.classList.remove("wide"); dock.classList.toggle("wide", dock.scrollWidth > dock.clientWidth + 1); }
  new ResizeObserver(room).observe(page);
  /** They grow as the pointer comes near. */
  function swell(x) {
    const papers = dock.querySelectorAll(".paper"), middles = x === null ? [] : [...papers].map(p => { const r = p.parentNode.getBoundingClientRect(); return r.left + r.width / 2; });
    papers.forEach((p, i) => { const far = x === null ? 1 : Math.min(1, Math.abs(x - middles[i]) / 120); p.parentNode.style.setProperty("--s", (1 + .42 * Math.cos(far * Math.PI / 2) ** 2).toFixed(3)); });
  }
  dock.onpointermove = e => { if (e.pointerType === "mouse" && !still.matches && !dock.matches(".wide")) swell(e.clientX); };
  dock.onpointerleave = () => swell(null);

  // A list you drop on the bar is minimized.
  const folds = () => drag?.list && !all().find(l => l.id === drag.list)?.away;
  dock.ondragover = e => { if (folds()) { e.preventDefault(); dock.classList.add("in"); } };
  dock.ondragleave = e => { if (!dock.contains(e.relatedTarget)) dock.classList.remove("in"); };
  dock.ondrop = e => { dock.classList.remove("in"); if (!folds()) return; e.preventDefault(); const { list } = drag; drag = null; thaw(); fold(list); dropped(); };

  function drawPage() {
    const seen = open(), here = seen.flatMap(c => c.lists), now = JSON.stringify([seen.map(c => [c.id, c.lists.map(l => l.id)]), !seen.length]), ids = new Set(here.map(l => l.id));
    const origin = new Map(all().map(l => [l.id, seat(l.id)?.getBoundingClientRect()]));
    drawDock();
    if (now !== order) {
      const were = places();
      thaw();
      const before = new Set(panes.keys()), known = order !== null, active = board.contains(document.activeElement) ? document.activeElement : null;
      order = now;
      for (const id of before) if (!ids.has(id)) panes.delete(id);
      for (const id of ids) if (!panes.has(id)) panes.set(id, pane(id));
      board.classList.toggle("none", !seen.length);
      board.style.gridTemplateColumns = "";
      if (!seen.length) { board.replaceChildren(port.root); requestAnimationFrame(() => { if (port.root.isConnected) port.focus(); }); }
      else {
        board.replaceChildren(...seen.map(c => {
          const stack = el("div", "stack", c.lists.map(l => { const { root } = panes.get(l.id); root.querySelectorAll(":scope > .grip").forEach(g => g.remove()); return root; }));
          stack.dataset.column = `todo ${c.id}`;
          return stack;
        }));
        resizable(board, seen.map(() => `minmax(200px, ${(41.6 / seen.length).toFixed(2)}fr)`), dropped)();
        if (known) for (const l of here) panes.get(l.id).update(l);
        if (known) travel(were, origin);
      }
      const born = known && wanted && [...ids].find(id => !before.has(id)), what = wanted;
      if (born) { wanted = null; requestAnimationFrame(() => { if (what === "new") panes.get(born)?.name.focus(); else reach(what); }); } else if (active?.isConnected) active.focus({ preventScroll: true });
    }
    if (!seen.length) port.update(all(), nameOf, left);
    for (const l of here) panes.get(l.id).update(l);
  }
  const port = harbour({
    async create(name) { const ok = await send("open", { name }); if (ok) requestAnimationFrame(() => panes.values().next().value?.write.field.focus()); return ok; },
    bring: id => { const list = all().find(l => l.id === id); if (list) unfold(list); },
    async all() { for (const l of all().filter(l => l.away)) await send("fold", { list: l.id, on: false }); }
  });

  // The small one: a list at a time, with the others one click away

  function mini() {
    const tabs = el("div", "tabs"), open = el("ul", "todos"), root = el("div", "mini", tabs, open), current = () => all().find(l => l.id === recall(LEFT, null)) ?? all()[0] ?? null, write = writer(() => current()?.id ?? null);
    root.append(write.root);
    let shown = "";
    const own = { root, field: write.field, update() {
      const list = current(), text = JSON.stringify([all().map(l => [l.id, l.name, left(l)]), list?.id, t("Unnamed")]);
      if (text !== shown) {
        shown = text;
        const name = tabs.contains(tabs.ownerDocument.activeElement) ? tabs.ownerDocument.activeElement.dataset.key : null;
        tabs.replaceChildren(...all().map(l => {
          const b = el("button", "", el("span", "cut", nameOf(l)), left(l) > 0 && el("small", "", String(left(l))));
          b.type = "button";
          b.setAttribute("aria-pressed", l === list);
          b.dataset.key = `lista ${l.id}`;
          b.onclick = () => { localStorage.setItem(LEFT, JSON.stringify(l.id)); refresh(); write.field.focus(); };
          return b;
        }));
        if (name) [...tabs.children].find(b => b.dataset.key === name)?.focus({ preventScroll: true });
      }
      tabs.hidden = all().length < 2;
      show(open, list, list?.items.filter(i => !i.done) ?? [], false);
      write.update();
    } };
    minis.add(own);
    own.update();
    return own;
  }
  /** Those that are no longer on any page are forgotten. */
  function refresh() {
    for (const m of minis) if (m.root.isConnected) { m.used = true; m.update(); } else if (m.used) minis.delete(m);
    if (page.isConnected) drawPage();
  }
  return { page, mini, update(now) { columns = now; refresh(); }, pending: () => all().reduce((n, l) => n + left(l), 0) };
}
