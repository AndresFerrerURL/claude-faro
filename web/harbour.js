import { el } from "./common.js";
import { t } from "./i18n.js";

// What To do shows when there is no list on the page: the lighthouse, and at sea a boat for each minimized list, with a container for
// each thing left to do. The light goes round on its own. The boat with the dashed line is the next list: it loads as you write its name.

const HOLD = 18, TURN = 22, REST = 120_000, still = matchMedia("(prefers-reduced-motion: reduce)");
const make = (tag, attributes = {}, ...inside) => { const n = document.createElementNS("http://www.w3.org/2000/svg", tag); for (const k in attributes) n.setAttribute(k, attributes[k]); n.append(...inside); return n; };
const tower = () => make("svg", { viewBox: "156 74 200 384", class: "tower", "aria-hidden": "true" }, make("path", { class: "body", d: "M206 214h100l28 206H178zM196 184h120v22H196zM256 78l50 42H206zM160 432h192v24H160z" }), make("path", { class: "bands", d: "M199 266h114l6 44H193zM188 354h136l6 44H182z" }), make("path", { class: "lamp", d: "M216 128h80v48h-80z" }));

function boat(cls = "") {
  const load = Array.from({ length: HOLD }, (_, i) => make("rect", { x: 22 + i % 6 * 8, y: 23 - Math.floor(i / 6) * 6, width: 7, height: 5, rx: .6 })), name = el("span", "cut");
  const root = el("button", `boat ${cls}`, make("svg", { viewBox: "0 0 76 46", "aria-hidden": "true" }, make("path", { class: "bridge", d: "M7 29V13h11v16" }), make("path", { class: "window", d: "M10 17h5v4h-5z" }), ...load, make("path", { class: "hull", d: "M2 28h72l-7 20H12z" })), name);
  // What the water does around it: the foam against the hull, and two ripples that spread out and vanish.
  const foam = make("path", { class: "foam" }), ripples = [0, .5].map(from => ({ from, path: make("path", { class: "ripple" }) }));
  root.type = "button";
  root.tabIndex = -1;
  return { root, ship: root.firstChild, foam, ripples, set(text, count) { name.textContent = text; load.forEach((r, i) => r.classList.toggle("on", i < count)); } };
}

/** `create`: makes a list with that name. `bring`: takes one back to the page. `all`: takes them all. */
export function harbour({ create, bring, all }) {
  const name = el("input"), go = el("button", "btn main"), back = el("button", "btn"), hint = el("p", "soft"), next = boat("next"), light = el("i", "beam"), glow = el("i", "glow"), house = tower(), west = el("div", "fleet west"), east = el("div", "fleet east");
  const deep = make("path", { class: "deep" }), skin = make("path", { class: "skin" }), around = make("g"), water = make("svg", { class: "water", "aria-hidden": "true" }, deep, around, skin), foams = make("g"), dashes = el("div", "waves", Array.from({ length: 9 }, () => el("i")));
  water.append(foams);
  const form = el("form", "", name, hint, el("div", "actions", go, back)), root = el("div", "harbour", el("div", "sky", form, west, east, water, light, glow, house), el("div", "sea", dashes));
  let shown = "", boats = [next], seen = [], width = 0, middle = 0, raf = 0, last = 0, time = 3, pace = 1, touched = performance.now();
  name.type = "text";
  name.maxLength = 60;
  back.type = "button";
  back.onclick = all;
  next.root.onclick = () => name.focus();
  form.onsubmit = e => { e.preventDefault(); if (name.value.trim()) create(name.value).then(ok => { if (ok) name.value = ""; write(); }); else name.focus(); };

  // The sea is a single line that all of them float on: each boat rises and leans with the piece of it that it has under it.

  /** How high the water is at `x`. By the lighthouse it is calm. */
  function height(x) {
    const near = Math.min(1, Math.max(0, (Math.abs(x - middle) - 52) / 80));
    return near * near * (3 - 2 * near) * (1.5 * Math.sin(x / 38 + time * .8) + 1.1 * Math.sin(x / 63 - time * .55) + .4 * Math.sin(x / 17 + time * 1.2));
  }
  const LINE = 9;
  function draw() {
    let line = "";
    for (let x = 0; x < width + 7; x += 7) line += `${x ? "L" : "M"}${x} ${(LINE + height(x)).toFixed(1)}`;
    skin.setAttribute("d", line);
    deep.setAttribute("d", `${line}V34H0z`);
    // It goes round, as seen from the sea: long to one side, short as it passes in front of you, and long to the other.
    const turn = time * 2 * Math.PI / TURN, reach = Math.cos(turn), front = Math.sin(turn);
    light.style.transform = `scaleX(${reach.toFixed(4)}) rotate(9deg)`;
    light.style.opacity = ((.84 + .16 * front) * Math.min(1, Math.abs(reach) / .5) ** 1.5).toFixed(3);
    glow.style.opacity = (Math.max(0, front) ** 8 * .8).toFixed(3);
    for (const { b, x, flip } of seen) {
      const rise = height(x), lean = Math.atan((height(x + 26) - height(x - 26)) / 52) * 180 / Math.PI * 1.25, bare = b === next && !name.value.trim();
      b.ship.style.transform = `translateY(${rise.toFixed(2)}px) rotate(${(lean * flip).toFixed(2)}deg)`;
      // The light is on it when it is on its side and passes at its height.
      const away = Math.abs(x - middle), down = Math.atan2(house.clientHeight * .8 - 12, away), beam = Math.atan(Math.tan(9 * Math.PI / 180) / Math.max(.001, Math.abs(reach)));
      b.root.classList.toggle("lit", reach * (x - middle) > 0 && Math.abs(down - beam) < .2);
      let foam = "";
      if (!bare) for (let i = 0; i < 11; i++) {
        const at = x + (i - 5) * 7.4 + Math.sin(time * .5 + i * 2.1 + x) * 1.6, size = 2 + 1.1 * Math.sin(time * .9 + i * 1.7 + x) - Math.abs(i - 5) * .12, y = LINE + height(at) + .8;
        if (size > .7) foam += `M${(at - size * 1.5).toFixed(1)} ${y.toFixed(1)}a${(size * 1.5).toFixed(1)} ${size.toFixed(1)} 0 0 1 ${(size * 3).toFixed(1)} 0z`;
      }
      b.foam.setAttribute("d", foam);
      for (const { from, path } of b.ripples) {
        const p = (time / 5.5 + from + away / 400) % 1, half = 37 + 15 * p, y = LINE + 5 + 6 * p, long = 15 - 5 * p, bend = 1.4 * Math.sin(time + from * 6);
        path.setAttribute("d", [-1, 1].map(s => `M${(x + s * half).toFixed(1)} ${(y - 1).toFixed(1)}q${(-s * long / 2).toFixed(1)} ${(2 + bend).toFixed(1)} ${(-s * long).toFixed(1)} 1`).join(""));
        path.style.opacity = (Math.sin(p * Math.PI) * (bare ? .2 : .42)).toFixed(2);
      }
    }
    dashes.style.transform = `translateX(${(Math.sin(time * .22) * 9).toFixed(2)}px)`;
  }
  /** Where everything is. Only when something changes. */
  function look() {
    width = root.clientWidth;
    middle = width / 2;
    seen = boats.filter(b => b.root.offsetTop < 20 && b.root.offsetWidth).map(b => ({ b, x: b.root.parentNode.offsetLeft + b.root.offsetLeft + b.root.offsetWidth / 2, flip: b.root.parentNode === west ? -1 : 1 }));
    around.replaceChildren(...seen.flatMap(({ b }) => b.ripples.map(r => r.path)));
    foams.replaceChildren(...seen.map(({ b }) => b.foam));
    if (width) { draw(); start(); }
  }
  // A page that never stops moving keeps the computer awake for nothing. After two minutes without you, the sea calms down until you are back.
  function step(now) {
    raf = 0;
    if (!root.isConnected || !root.clientWidth) return;
    const past = Math.min(50, now - last) / 1000, to = now - touched < REST ? 1 : 0;
    last = now;
    pace += (to - pace) * Math.min(1, past * .9);
    if (!to && pace < .01) return;
    time += past * pace;
    draw();
    raf = requestAnimationFrame(step);
  }
  function start() { if (!raf && !still.matches && root.isConnected) { last = performance.now(); raf = requestAnimationFrame(step); } }
  const wake = () => { touched = performance.now(); start(); };
  for (const type of ["pointermove", "pointerdown", "keydown", "focus"]) addEventListener(type, wake, { passive: true });
  still.addEventListener("change", () => { cancelAnimationFrame(raf); raf = 0; look(); });
  new ResizeObserver(look).observe(root);
  function write() {
    const text = name.value.trim();
    next.set(text, Math.min(HOLD, text.length));
    next.root.classList.toggle("named", !!text);
    go.classList.toggle("ready", !!text);
  }
  name.oninput = () => { write(); if (!raf) draw(); };

  return { root, focus() { touched = performance.now(); name.focus({ preventScroll: true }); }, update(lists, called, left) {
    const text = JSON.stringify([lists.map(l => [l.id, l.name, left(l)]), t("Create")]);
    if (text === shown) return;
    shown = text;
    name.placeholder = lists.length ? t("Name of a new list") : t("Name your first list");
    name.setAttribute("aria-label", name.placeholder);
    hint.textContent = t("The ones you have are minimized. Click a boat, or its name in the bar.");
    hint.hidden = !lists.length;
    go.textContent = t("Create");
    next.root.title = t("New list");
    back.textContent = t("Open them all");
    back.hidden = lists.length < 2;
    const minimized = lists.map(l => { const b = boat(); b.set(called(l), Math.min(HOLD, left(l))); b.root.title = t("Bring it back"); b.root.onclick = () => bring(l.id); return b; }), sides = [[next.root], []];
    // One to each side, from the lighthouse outwards.
    minimized.forEach((b, i) => sides[(i + 1) % 2].push(b.root));
    east.replaceChildren(...sides[0]);
    west.replaceChildren(...sides[1]);
    boats = [next, ...minimized];
    write();
    look();
  } };
}
