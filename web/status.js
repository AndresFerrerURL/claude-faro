import { t } from "./i18n.js";
import { age, ago, bar, el, icon, live, named, pulse, wants } from "./common.js";

// Status: the lighthouse in the centre, a cable to each session and another from each session to its subagents.
// The pulses are not decoration: each one is a real action. The beam points at whoever is waiting for you.

const make = (tag, attributes = {}) => { const n = document.createElementNS("http://www.w3.org/2000/svg", tag); for (const k in attributes) n.setAttribute(k, attributes[k]); return n; };
const clamp = (n, min, max) => Math.max(min, Math.min(max, n));
const still = matchMedia("(prefers-reduced-motion: reduce)");
const POINTS = 14, LAMP = 25, EDGE = 24, HUB = 104;
// Outside the map: when you leave and come back, every box is where it was.
const sides = new Map();
let moved = new Map();
try { moved = new Map(JSON.parse(localStorage.getItem("places"))); } catch {}

function lighthouse() {
  const svg = make("svg", { viewBox: "156 74 200 384", class: "tower", "aria-hidden": "true" });
  svg.append(make("path", { class: "body", d: "M206 214h100l28 206H178zM196 184h120v22H196zM256 78l50 42H206zM160 432h192v24H160z" }),
    make("path", { class: "bands", d: "M199 266h114l6 44H193zM188 354h136l6 44H182z" }), make("path", { class: "lamp", d: "M216 128h80v48h-80z" }));
  return svg;
}

export function statusMap({ select, chat, amount, keep, changed, dropped }) {
  const beamFill = make("linearGradient", { id: "beam", gradientUnits: "userSpaceOnUse" }), beamShape = make("polygon", { class: "beam", fill: "url(#beam)" });
  beamFill.append(make("stop", { offset: 0, class: "near" }), make("stop", { offset: 1, class: "far" }));
  const defs = make("defs"), cables = make("g"), wires = make("svg", { class: "wires", "aria-hidden": "true" });
  defs.append(beamFill);
  wires.append(defs, beamShape, cables);
  const told = el("p", "told"), hub = el("div", "hub", lighthouse(), told), canvas = el("div", "canvas", wires, hub), root = el("section", "map", canvas);
  root.setAttribute("aria-label", t("Your sessions and their subagents"));

  const nodes = new Map(), ropes = new Map(), me = { x: 0, y: 0, tx: 0, ty: 0, placed: false }, beam = { angle: -Math.PI / 2, reach: 0, spread: 0.1, light: 0 };
  let size = { w: 0, h: 0 }, drag = null, energy = 0, shape = "", raf = 0, last = 0, turn = 0;

  // Boxes

  const facts = list => el("div", "facts-line", list.filter(Boolean).map(t => el("span", "", t)));
  const many = (n, one, more) => n > 0 && `${n} ${t(n === 1 ? one : more)}`;
  function pick(text, label, action) {
    const b = el("button", "pick", text);
    b.dataset.key = "pick";
    if (label) b.setAttribute("aria-label", label);
    b.onclick = action;
    return b;
  }
  function toChat(s) {
    if (!s.local) return null;
    const b = el("button", s.state === "need" ? "btn main talk" : "tool talk", icon("chat"), s.state === "need" && t("Go to chat"));
    b.title = t("Go to chat");
    b.setAttribute("aria-label", t("Go to chat: {0}", s.title));
    b.dataset.key = "chat";
    b.onclick = () => chat(s);
    return b;
  }
  const chatBox = (s, project, now) => [
    el("div", "top", live(s), pick(s.title, null, () => select(s.id)), s.state !== "need" && toChat(s)),
    facts([project, s.state === "done" || s.recent ? age(now, s.since, "finished just now", "finished {0} ago") : s.state === "need" ? age(now, s.since, "just asked", "waiting for {0}") : age(now, s.since, "just started", "running for {0}")]),
    el("p", "say", wants(s) ?? s.now),
    s.state === "need" && toChat(s),
    s.progress && [bar(s), el("p", "step", t("Step {0} of {1}, ~{2}%", s.progress.step, s.progress.total, s.progress.percent))],
    s.state === "work" && pulse(s.beats),
    s.state !== "need" && s.files.length > 0 && el("p", "edits", named(s.files, s.edited, 3)),
    facts([s.model, s.context > 0 && t("{0} context", amount(s.context)), many(s.errors, "error", "errors")])
  ];
  const agentBox = (a, s, now) => a.state === "finished" ? [el("div", "top", live(a), pick(a.name, t("{0}, subagent of {1}, finished", a.name, s.title), () => select(s.id, a.id))), el("p", "say", a.now)] : [
    el("div", "top", live(a), pick(a.name, t("{0}, subagent of {1}", a.name, s.title), () => select(s.id, a.id))),
    el("p", "say", a.now),
    pulse(a.beats),
    a.files.length > 0 && el("p", "edits", named(a.files, a.files.length, 2)),
    facts([a.state === "quiet" ? t("Quiet for {0}", ago(now, a.last)) : age(now, a.started, "Just launched"), a.model, many(a.acts, "action", "actions"), many(a.errors, "error", "errors")])
  ];

  function place(id, more, signature, build) {
    let n = nodes.get(id);
    if (!n) {
      n = { id, box: el("article"), x: 0, y: 0, tx: 0, ty: 0, placed: false, acts: more.acts };
      nodes.set(id, n);
      canvas.append(n.box);
      n.box.onpointerdown = e => grab(e, n);
    }
    // If things have happened since last time, pulses travel to whoever launched it.
    if (n.placed && (more.acts > n.acts || (more.state !== n.state && more.state !== "work"))) spark(id, true, clamp(more.acts - n.acts, 1, 3));
    Object.assign(n, more, { alive: true });
    n.box.dataset.chat = more.chat;
    n.box.className = `box ${more.kind} is-${more.state}${more.selected ? " selected" : ""}`;
    const text = JSON.stringify(signature);
    if (n.signature !== text) { n.signature = text; keep(n.box, () => n.box.replaceChildren(...build().flat(Infinity).filter(Boolean))); }
    return n;
  }

  // Where each one goes

  /** Of the finished ones you see the last three; the rest share a single box. */
  function visible(s) {
    const parents = new Set(s.agents.filter(a => a.state !== "finished").map(a => a.parent)), over = s.agents.filter(a => a.state === "finished" && !parents.has(a.id)).sort((a, b) => b.last - a.last).slice(3);
    return { shown: s.agents.filter(a => !over.includes(a)), over };
  }

  function update(cards, { projectOf, now, minute, selected, agent, idle }) {
    for (const n of nodes.values()) n.alive = false;
    for (const s of [...cards].sort((a, b) => a.created - b.created)) {
      const project = projectOf(s.id), chosen = selected === s.id;
      place(s.id, { kind: "chat", state: s.state, acts: s.acts, parent: null, chat: s.id, depth: 0, selected: chosen && !agent, since: s.since },
        [minute, project, s.title, s.state, s.doing, s.need?.text, s.now, s.progress, s.steps, s.beats, s.files, s.model, s.context, s.edited, s.errors, s.local], () => chatBox(s, project, now));
      const { shown, over } = visible(s), add = (list, depth) => {
        for (const a of list) {
          place(`${s.id}/${a.id}`, { kind: "agent", state: a.state, acts: a.acts, parent: depth ? `${s.id}/${a.parent}` : s.id, chat: s.id, depth, selected: chosen && agent === a.id },
            [minute, a.name, a.now, a.state, a.doing, a.beats, a.files, a.model, a.acts, a.errors, a.last], () => agentBox(a, s, now));
          add(shown.filter(x => x.parent === a.id), depth + 1);
        }
      };
      add(shown.filter(a => !shown.some(x => x.id === a.parent)), 0);
      if (over.length) place(`${s.id}/+`, { kind: "agent rest", state: "finished", acts: 0, parent: s.id, chat: s.id, depth: 0, selected: false }, over.length, () => [pick(over.length === 1 ? t("1 more finished") : t("{0} more finished", over.length), null, () => select(s.id))]);
    }
    for (const n of [...nodes.values()].filter(n => !n.alive)) remove(n);
    for (const id of moved.keys()) if (!nodes.has(id)) moved.delete(id);

    const waiting = cards.filter(s => s.state === "need").length, working = cards.filter(s => s.state === "work").length;
    told.textContent = waiting ? waiting === 1 ? t("1 needs you") : t("{0} need you", waiting) : working ? t("{0} working", working) : cards.length ? t("All done") : idle ? t("Nothing running") : t("No sessions");
    hub.classList.toggle("lit", waiting > 0);
    connect();
    layout();
  }

  function layout() {
    const w = Math.max(600, root.clientWidth), h = root.clientHeight;
    if (!root.clientWidth) return;
    const chats = [...nodes.values()].filter(n => n.kind === "chat"), both = w >= 1240 && chats.length > 1, side = both ? (w - EDGE * 2 - HUB) / 2 : w - EDGE * 2 - HUB;
    const near = clamp(side * 0.115, 46, 120), far = clamp(side * 0.1, 40, 100), rest = side - near - far, wide = Math.min(340, rest * 0.56), narrow = Math.min(280, rest * 0.44);
    const under = c => [...nodes.values()].filter(n => n.chat === c.id && n !== c);
    for (const n of nodes.values()) n.box.style.width = `${n.w = Math.round(n.kind === "chat" ? wide : narrow - n.depth * 22)}px`;
    for (const n of nodes.values()) n.h = n.box.offsetHeight;
    const tall = list => list.reduce((sum, n) => sum + n.h, 0) + Math.max(0, list.length - 1) * 12, room = c => Math.max(c.h, tall(under(c)));
    const total = { "-1": 0, 1: 0 };
    for (const c of chats) if (sides.has(c.id)) total[sides.get(c.id)] += room(c) + 34;
    for (const c of chats) if (!sides.has(c.id)) { const s = total[1] <= total[-1] ? 1 : -1; sides.set(c.id, s); total[s] += room(c) + 34; }
    const sideOf = c => both ? sides.get(c.id) : 1, groups = both ? [-1, 1] : [1];
    const high = Math.max(h, ...groups.map(g => chats.filter(c => sideOf(c) === g).reduce((sum, c) => sum + room(c) + 34, 0) - 34 + EDGE * 2));
    // On a single side, the spare width is shared out so it does not stick to one edge.
    const middle = both || !chats.length ? w / 2 : EDGE + HUB / 2 + (rest - wide - narrow) * 0.6;
    canvas.style.width = `${w}px`;
    canvas.style.height = `${high}px`;
    wires.setAttribute("viewBox", `0 0 ${w} ${high}`);
    size = { w, h: high };
    for (const g of groups) {
      const mine = chats.filter(c => sideOf(c) === g);
      let y = (high - mine.reduce((sum, c) => sum + room(c) + 34, -34)) / 2;
      for (const c of mine) {
        const list = under(c), all = room(c), x = g > 0 ? middle + HUB / 2 + near : middle - HUB / 2 - near - c.w, [dx, dy] = moved.get(c.id) ?? [0, 0];
        // A session and its subagents move as one: at the edge they all stop together.
        const wide = list.length ? c.w + far + Math.max(...list.map(n => n.w + n.depth * 22)) : c.w, start = g > 0 ? x : x + c.w - wide;
        const shift = [clamp(dx, 4 - start, size.w - 4 - wide - start), clamp(dy, 4 - y, size.h - 4 - all - y)];
        aim(c, x, y + (all - c.h) / 2, g, shift);
        let top = y + (all - tall(list)) / 2;
        for (const n of list) {
          const own = moved.get(n.id) ?? [0, 0];
          aim(n, g > 0 ? x + c.w + far + n.depth * 22 : x - far - n.depth * 22 - n.w, top, g, [shift[0] + own[0], shift[1] + own[1]]);
          top += n.h + 12;
        }
        y += all + 34;
      }
    }
    me.x = me.tx = middle;
    follow();
    changed(moved.size > 0);
    // Data arrives every two seconds; the cables are only recalculated if something has moved.
    const now = [w, h, ...[...nodes.values()].map(n => [n.id, n.tx, n.ty, n.w, n.h])].join();
    if (now !== shape || drag) { shape = now; wake(still.matches ? 1 : 260); }
  }
  function aim(n, x, y, side, [dx, dy]) {
    n.side = side;
    n.tx = clamp(x + dx, 4, size.w - n.w - 4);
    n.ty = clamp(y + dy, 4, size.h - n.h - 4);
    if (n.placed) return;
    // A new subagent comes out of its session; what was already there appears in place.
    const from = nodes.get(n.parent) ?? null, born = me.placed && !still.matches;
    n.x = born && from ? from.x : n.tx;
    n.y = born && from ? from.y : n.ty;
    n.placed = true;
  }
  /** The lighthouse stays in view even if you scroll. */
  function follow() {
    me.ty = clamp(root.scrollTop + root.clientHeight / 2, 90, size.h - 90);
    if (!me.placed) { me.y = me.ty; me.placed = true; }
  }
  function remove(n) {
    nodes.delete(n.id);
    n.box.classList.add("gone");
    n.box.inert = true;
    setTimeout(() => n.box.remove(), 260);
  }

  // Cables: real ropes, with weight, that stay still when nothing happens

  function connect() {
    for (const n of nodes.values()) if (!ropes.has(n.id)) ropes.set(n.id, rope());
    if (!nodes.size && !ropes.has("suelto")) ropes.set("suelto", rope());
    for (const [id, r] of ropes) {
      const n = nodes.get(id);
      if (n) r.group.setAttribute("class", `cable is-${n.state} ${n.kind}`);
      else if (id !== "suelto" || nodes.size) {
        // It unplugs and falls.
        ropes.delete(id);
        falling.add(r);
        r.free = true;
        r.group.classList.add("gone");
        setTimeout(() => { falling.delete(r); r.group.remove(); }, 900);
      }
    }
  }
  const falling = new Set();
  function rope() {
    const line = make("path", { class: "line" }), bolus = make("path", { class: "spark" }), a = make("circle", { r: 5.5 }), b = make("circle", { r: 5.5 }), group = make("g", { class: "cable" });
    group.append(line, bolus, a, b);
    cables.append(group);
    return { group, line, bolus, a, b, points: null, queue: 0, run: null };
  }
  function ends(id, r) {
    const n = nodes.get(id);
    if (!n) return r.ends ?? [me.x + 26, me.y + 40, me.x + 90, me.y + 150];
    const parent = nodes.get(n.parent), x = n.side > 0 ? n.x : n.x + n.w;
    if (!parent) {
      const mates = [...nodes.values()].filter(m => !m.parent && m.side === n.side).sort((a, b) => a.y - b.y), at = (mates.indexOf(n) + 1) / (mates.length + 1);
      return [me.x + n.side * (23 + at * 10), me.y - 34 + at * 96, x, n.y + n.h / 2];
    }
    if (n.depth) return [parent.side > 0 ? parent.x + 11 : parent.x + parent.w - 11, parent.y + parent.h, x, n.y + n.h / 2];
    const mates = [...nodes.values()].filter(m => m.parent === n.parent).sort((a, b) => a.y - b.y), at = (mates.indexOf(n) + 1) / (mates.length + 1);
    return [parent.side > 0 ? parent.x + parent.w : parent.x, parent.y + parent.h * at, x, n.y + n.h / 2];
  }
  function simulate(id, r, steps) {
    const [ax, ay, bx, by] = r.ends = ends(id, r), far = Math.hypot(bx - ax, by - ay), piece = (id === "suelto" ? 130 : far * 1.05 + 16) / (POINTS - 1), loose = r.free || id === "suelto";
    r.points ??= Array.from({ length: POINTS }, (_, i) => { const t = i / (POINTS - 1), x = ax + (bx - ax) * t, y = ay + (by - ay) * t + Math.sin(t * Math.PI) * (far * 0.12 + 10); return { x, y, ox: x, oy: y }; });
    const p = r.points, z = POINTS - 1;
    for (let s = 0; s < steps; s++) {
      for (const q of p) { const vx = (q.x - q.ox) * 0.955, vy = (q.y - q.oy) * 0.955; q.ox = q.x; q.oy = q.y; q.x += vx; q.y += vy + 0.42; }
      for (let k = 0; k < 14; k++) {
        p[0].x = ax; p[0].y = ay;
        if (!loose) { p[z].x = bx; p[z].y = by; }
        for (let i = 0; i < z; i++) {
          const a = p[i], b = p[i + 1], dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1, f = (d - piece) / d / 2;
          a.x += dx * f; a.y += dy * f; b.x -= dx * f; b.y -= dy * f;
        }
      }
      p[0].x = ax; p[0].y = ay;
      if (!loose) { p[z].x = bx; p[z].y = by; }
    }
  }
  function paint(r) {
    const p = r.points, z = POINTS - 1, f = n => n.toFixed(1);
    let d = `M${f(p[0].x)} ${f(p[0].y)}`;
    for (let i = 1; i < z; i++) { const end = i === z - 1 ? p[z] : { x: (p[i].x + p[i + 1].x) / 2, y: (p[i].y + p[i + 1].y) / 2 }; d += `Q${f(p[i].x)} ${f(p[i].y)} ${f(end.x)} ${f(end.y)}`; }
    r.line.setAttribute("d", d);
    r.a.setAttribute("cx", p[0].x); r.a.setAttribute("cy", p[0].y);
    r.b.setAttribute("cx", p[z].x); r.b.setAttribute("cy", p[z].y);
    if (r.run) r.bolus.setAttribute("d", d);
  }

  // Pulses

  function spark(id, up, times = 1) {
    const r = ropes.get(id);
    if (!r || still.matches || document.hidden) return;
    r.up = up;
    r.queue = Math.min(3, r.queue + times);
    wake(0);
  }
  function travel(r, t) {
    if (!r.run && r.queue) { r.queue--; r.run = { from: t, long: r.line.getTotalLength() }; r.bolus.setAttribute("d", r.line.getAttribute("d")); }
    if (!r.run) return false;
    const { from, long } = r.run, part = (t - from) / clamp(long * 2.6, 420, 1100);
    if (part >= 1) { r.run = null; r.bolus.removeAttribute("d"); return r.queue > 0; }
    const at = (r.up ? 1 - part : part) * (long + 22) - 22;
    r.bolus.setAttribute("stroke-dasharray", `22 ${long * 2}`);
    r.bolus.setAttribute("stroke-dashoffset", -at);
    return true;
  }

  // The beam

  function shine() {
    const waiting = [...nodes.values()].filter(n => n.kind === "chat" && n.state === "need").sort((a, b) => a.since - b.since), n = waiting[turn % (waiting.length || 1)], y = me.y - 63 + LAMP;
    let busy = false;
    const ease = (key, to) => { const gap = to - beam[key]; beam[key] += still.matches ? gap : gap * 0.09; if (Math.abs(gap) > 0.004) busy = true; };
    if (n) {
      const dx = n.x + n.w / 2 - me.x, dy = n.y + n.h / 2 - y, far = Math.hypot(dx, dy);
      let to = Math.atan2(dy, dx);
      to += Math.round((beam.angle - to) / (2 * Math.PI)) * 2 * Math.PI;
      ease("angle", to);
      ease("reach", far + n.w * 0.45);
      ease("spread", Math.atan((n.h / 2 + 16) / Math.max(80, far)));
    }
    ease("light", n ? 1 : 0);
    const { angle, reach, spread, light } = beam, point = (a, d, off = 0) => `${me.x + Math.cos(a) * d - Math.sin(a) * off},${y + Math.sin(a) * d + Math.cos(a) * off}`;
    beamShape.setAttribute("points", `${point(angle, 0, -7)} ${point(angle - spread, reach)} ${point(angle + spread, reach)} ${point(angle, 0, 7)}`);
    beamShape.setAttribute("opacity", light);
    beamFill.setAttribute("x1", me.x); beamFill.setAttribute("y1", y);
    beamFill.setAttribute("x2", me.x + Math.cos(angle) * reach); beamFill.setAttribute("y2", y + Math.sin(angle) * reach);
    return busy;
  }

  // A single loop, which stops when everything is still

  function wake(frames) {
    energy = Math.max(energy, frames);
    raf ||= requestAnimationFrame(t => { last = t - 16.7; frame(t); });
  }
  function frame(t) {
    raf = 0;
    if (!root.isConnected) return;
    const steps = clamp(Math.floor((t - last) / 16.6), 0, 4);
    last += steps * 16.6;
    if (t - last > 100) last = t;
    let busy = false;
    for (let s = 0; s < steps; s++) for (const n of [me, ...nodes.values()]) {
      const dx = n.tx - n.x, dy = n.ty - n.y, far = Math.abs(dx) + Math.abs(dy) > 0.4;
      n.x = far && !still.matches ? n.x + dx * 0.16 : n.tx;
      n.y = far && !still.matches ? n.y + dy * 0.16 : n.ty;
      busy ||= far;
    }
    if (steps) {
      const swinging = energy > 0 || busy || drag;
      hub.style.transform = `translate(${me.x - HUB / 2}px, ${me.y - 63}px)`;
      for (const n of nodes.values()) n.box.style.transform = `translate(${n.x.toFixed(1)}px, ${n.y.toFixed(1)}px)`;
      if (swinging) for (const [id, r] of ropes) { simulate(id, r, still.matches ? 300 : steps); paint(r); }
      for (const r of falling) { simulate("", r, steps); paint(r); }
      if (shine()) busy = true;
      energy -= steps;
    }
    for (const r of ropes.values()) if (travel(r, t)) busy = true;
    if (busy || energy > 0 || drag || falling.size) raf = requestAnimationFrame(frame); else energy = 0;
  }

  // Hands

  function grab(e, n) {
    if (e.button || e.target.closest(".talk")) return;
    const own = moved.get(n.id) ?? [0, 0];
    drag = { n, x: e.clientX, y: e.clientY, own, on: false };
    const move = m => {
      const dx = m.clientX - drag.x, dy = m.clientY - drag.y;
      if (!drag.on && Math.hypot(dx, dy) < 6) return;
      if (!drag.on) { drag.on = true; n.box.setPointerCapture(e.pointerId); n.box.classList.add("held"); }
      moved.set(n.id, [own[0] + dx, own[1] + dy]);
      layout();
    };
    const drop = () => {
      removeEventListener("pointermove", move);
      removeEventListener("pointerup", drop);
      removeEventListener("pointercancel", drop);
      n.box.classList.remove("held");
      if (drag?.on) {
        // Dropping a box does not count as clicking it.
        const stop = c => { c.stopPropagation(); c.preventDefault(); };
        n.box.addEventListener("click", stop, { capture: true, once: true });
        setTimeout(() => n.box.removeEventListener("click", stop, { capture: true }), 50);
        dropped();
        localStorage.setItem("places", JSON.stringify([...moved]));
      }
      drag = null;
    };
    addEventListener("pointermove", move);
    addEventListener("pointerup", drop);
    addEventListener("pointercancel", drop);
  }
  // Run the mouse over a cable and it moves.
  root.onpointermove = e => {
    if (drag || still.matches) return;
    const at = canvas.getBoundingClientRect(), x = e.clientX - at.left, y = e.clientY - at.top;
    let hit = false;
    for (const r of ropes.values()) for (const p of r.points ?? []) if (Math.hypot(p.x - x, p.y - y) < 16) { p.ox -= clamp(e.movementX, -9, 9) * 0.5; p.oy -= clamp(e.movementY, -9, 9) * 0.5; hit = true; }
    if (hit) wake(200);
  };
  root.onscroll = () => { follow(); wake(120); };
  new ResizeObserver(() => { if (root.isConnected) layout(); }).observe(root);
  const insist = setInterval(() => {
    if (!root.isConnected) return clearInterval(insist);
    if (document.hidden) return;
    const waiting = [...nodes.values()].filter(n => n.kind === "chat" && n.state === "need");
    for (const n of waiting) spark(n.id, true);
    if (waiting.length > 1) { turn++; wake(60); }
  }, 4000);

  return {
    root, update, sideOf: id => nodes.get(id)?.side ?? 1,
    tidy() { moved.clear(); localStorage.removeItem("places"); layout(); },
    show(id) { nodes.get(id)?.box.scrollIntoView({ block: "nearest" }); }
  };
}
