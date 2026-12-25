import { el } from "./common.js";
import { t } from "./i18n.js";

// What To do shows when there is no list on the page: the lighthouse, and at sea a boat for each minimized list, with a container for
// each thing left to do. The light follows your pointer. The boat with the dashed line is the next list: it loads as you write its name.

const HOLD = 18;
const make = (tag, attributes = {}, ...inside) => { const n = document.createElementNS("http://www.w3.org/2000/svg", tag); for (const k in attributes) n.setAttribute(k, attributes[k]); n.append(...inside); return n; };
const tower = () => make("svg", { viewBox: "156 74 200 384", class: "tower", "aria-hidden": "true" }, make("path", { class: "body", d: "M206 214h100l28 206H178zM196 184h120v22H196zM256 78l50 42H206zM160 432h192v24H160z" }), make("path", { class: "bands", d: "M199 266h114l6 44H193zM188 354h136l6 44H182z" }), make("path", { class: "lamp", d: "M216 128h80v48h-80z" }));

function boat(cls = "") {
  const load = Array.from({ length: HOLD }, (_, i) => make("rect", { x: 22 + i % 6 * 8, y: 23 - Math.floor(i / 6) * 6, width: 7, height: 5, rx: .6 })), name = el("span", "cut");
  const root = el("button", `boat ${cls}`, make("svg", { viewBox: "0 0 76 46", "aria-hidden": "true" }, make("path", { class: "bridge", d: "M7 29V13h11v16" }), make("path", { class: "window", d: "M10 17h5v4h-5z" }), ...load, make("path", { class: "hull", d: "M3 29h70l-9 13H13z" })), name);
  root.type = "button";
  root.tabIndex = -1;
  return { root, set(text, count) { name.textContent = text; load.forEach((r, i) => r.classList.toggle("on", i < count)); } };
}

/** `create`: makes a list with that name. `bring`: takes one back to the page. `all`: takes them all. */
export function harbour({ create, bring, all }) {
  const name = el("input"), go = el("button", "btn main"), back = el("button", "btn"), hint = el("p", "soft"), next = boat("next"), light = el("i", "beam"), house = tower(), west = el("div", "fleet west"), east = el("div", "fleet east");
  const form = el("form", "", name, hint, el("div", "actions", go, back)), root = el("div", "harbour", el("div", "sky", light, west, east, house), el("div", "sea", el("div", "waves", Array.from({ length: 9 }, () => el("i"))), form));
  let shown = "", lists = [], angle = null;
  name.type = "text";
  name.maxLength = 60;
  back.type = "button";
  back.onclick = all;
  next.root.onclick = () => name.focus();
  form.onsubmit = e => { e.preventDefault(); if (name.value.trim()) create(name.value).then(ok => { if (ok) name.value = ""; write(); }); else name.focus(); };

  /** Turns the light the short way round, and lights up what it falls on. */
  function shine(x, y) {
    const r = house.getBoundingClientRect(), from = { x: r.left + r.width / 2, y: r.top + r.height * .2 }, to = Math.atan2(y - from.y, x - from.x) * 180 / Math.PI;
    if (!r.width) return;
    angle = angle === null ? to : angle + ((to - angle) % 360 + 540) % 360 - 180;
    light.style.rotate = `${angle}deg`;
    for (const b of root.querySelectorAll(".boat")) { const at = b.getBoundingClientRect(), own = Math.atan2(at.top + 22 - from.y, at.left + at.width / 2 - from.x) * 180 / Math.PI; b.classList.toggle("lit", Math.abs(((own - to) % 360 + 540) % 360 - 180) < 11); }
  }
  const at = box => { const r = box.getBoundingClientRect(); shine(r.left + r.width / 2, r.top + 24); };
  root.onpointermove = e => { if (e.pointerType === "mouse") shine(e.clientX, e.clientY); };
  function write() {
    const text = name.value.trim();
    next.set(text, Math.min(HOLD, text.length));
    next.root.classList.toggle("named", !!text);
    go.classList.toggle("ready", !!text);
  }
  name.oninput = () => { write(); at(next.root); };

  return { root, focus() { name.focus({ preventScroll: true }); at(next.root); }, update(now, called, left) {
    const text = JSON.stringify([now.map(l => [l.id, l.name, left(l)]), t("Create")]);
    if (text === shown) return;
    shown = text;
    lists = now;
    name.placeholder = lists.length ? t("Name of a new list") : t("Name your first list");
    name.setAttribute("aria-label", name.placeholder);
    hint.textContent = lists.length ? t("The ones you have are minimized. Click a boat, or its name in the bar.") : t("A project, the shopping, whatever you like. You can have several on the page.");
    go.textContent = t("Create");
    next.root.title = t("New list");
    back.textContent = t("Open them all");
    back.hidden = lists.length < 2;
    const boats = lists.map(l => { const b = boat(); b.set(called(l), Math.min(HOLD, left(l))); b.root.title = t("Bring it back"); b.root.onclick = () => bring(l.id); return b.root; }), sides = [[next.root], []];
    // One to each side, from the lighthouse outwards.
    boats.forEach((b, i) => sides[(i + 1) % 2].push(b));
    east.replaceChildren(...sides[0]);
    west.replaceChildren(...sides[1]);
    write();
  } };
}
