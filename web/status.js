import { t } from "./i18n.js";
import { recall, remember } from "./memory.js";
import { age, ago, bar, el, icon, live, named, pulse, relay, wants } from "./common.js";

// Status: the lighthouse in the centre, a cable to each session and another from each session to its subagents.
// The pulses are not decoration: each one is a real action. The beam points at whoever is waiting for you.

const make = (tag, attributes = {}) => { const n = document.createElementNS("http://www.w3.org/2000/svg", tag); for (const k in attributes) n.setAttribute(k, attributes[k]); return n; };
const clamp = (n, min, max) => Math.max(min, Math.min(max, n));
const still = matchMedia("(prefers-reduced-motion: reduce)");
const POINTS = 14, LAMP = 25, EDGE = 24, FOOT = 46, GAP = 34, AIR = 10, HUB = 104, DROP = 66;
// Outside the map: when you leave and come back, every box is where it was.
const sides = new Map();
let moved = new Map();

function lighthouse() {
  const svg = make("svg", { viewBox: "156 74 200 384", class: "tower", "aria-hidden": "true" });
  svg.append(make("path", { class: "body", d: "M206 214h100l28 206H178zM196 184h120v22H196zM256 78l50 42H206zM160 432h192v24H160z" }),
    make("path", { class: "bands", d: "M199 266h114l6 44H193zM188 354h136l6 44H182z" }), make("path", { class: "lamp", d: "M216 128h80v48h-80z" }));
  return svg;
}

export function statusMap({ select, chat, amount, keep, changed, dropped }) {
  moved = new Map(recall("places", []));
  const beamFill = make("linearGradient", { id: "beam", gradientUnits: "userSpaceOnUse" }), beamShape = make("polygon", { class: "beam", fill: "url(#beam)" });
  beamFill.append(make("stop", { offset: 0, class: "near" }), make("stop", { offset: 1, class: "far" }));
  const defs = make("defs"), cables = make("g"), wires = make("svg", { class: "wires", "aria-hidden": "true" });
  defs.append(beamFill);
  wires.append(defs, beamShape, cables);
  const told = el("p", "told"), hub = el("div", "hub", lighthouse(), told), canvas = el("div", "canvas", wires, hub), root = el("section", "map", canvas);
  root.setAttribute("aria-label", t("Your sessions and their subagents"));

  const nodes = new Map(), ropes = new Map(), me = { x: 0, y: 0, tx: 0, ty: 0, placed: false }, beam = { angle: -Math.PI / 2, reach: 0, spread: 0.1, light: 0 };
  let size = { w: 0, h: 0 }, centre = null, column = 0, drag = null, energy = 0, shape = "", raf = 0, last = 0, turn = 0;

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
    facts([project, s.state === "done" || s.recent ? age(now, s.since, "finished just now", "finished {0} ago") : s.state === "need" ? age(now, s.since, "just asked", "waiting for {0}") : s.state === "hold" ? t("asked {0} ago", ago(now, s.since)) : age(now, s.since, "just started", "running for {0}")]),
    el("p", "say", wants(s) ?? s.now),
    relay(s),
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
      n = { id, box: el("article"), x: 0, y: 0, tx: 0, ty: 0, placed: false };
      nodes.set(id, n);
      canvas.append(n.box);
      n.box.onpointerdown = e => grab(e, n);
    }
    Object.assign(n, more, { alive: true });
    n.box.dataset.chat = more.chat;
    n.box.className = `box ${more.kind} is-${more.state}${more.selected ? " selected" : ""}`;
    const text = JSON.stringify(signature);
    if (n.signature !== text) { n.signature = text; keep(n.box, () => n.box.replaceChildren(...build().flat(Infinity).filter(Boolean))); }
    return n;
  }

  // Where each one goes

  /** Of the finished ones you see the last three, fewer if there are many everywhere; the rest share a single box. */
  function visible(s, most) {
    const parents = new Set(s.agents.filter(a => a.state !== "finished").map(a => a.parent)), over = s.agents.filter(a => a.state === "finished" && !parents.has(a.id)).sort((a, b) => b.last - a.last).slice(most);
    return { shown: s.agents.filter(a => !over.includes(a)), over };
  }

  function update(cards, { projectOf, now, minute, selected, agent, idle }) {
    const seen = new Set(cards.map(s => s.id)), finished = cards.reduce((sum, s) => sum + s.agents.filter(a => a.state === "finished").length, 0), most = finished > 14 ? 0 : finished > 7 ? 1 : 3;
    for (const n of nodes.values()) n.alive = false;
    for (const s of [...cards].sort((a, b) => a.created - b.created)) {
      const project = projectOf(s.id), chosen = selected === s.id;
      place(s.id, { kind: "chat", state: s.state, parent: seen.has(s.boss) ? s.boss : null, chat: s.id, depth: 0, selected: chosen && !agent, since: s.since },
        [minute, project, s.title, s.state, s.doing, s.need?.text, s.now, s.holder, s.progress, s.steps, s.beats, s.files, s.model, s.context, s.edited, s.errors, s.local], () => chatBox(s, project, now));
      const { shown, over } = visible(s, most), add = (list, depth) => {
        for (const a of list) {
          place(`${s.id}/${a.id}`, { kind: "agent", state: a.state, parent: depth ? `${s.id}/${a.parent}` : s.id, chat: s.id, depth, selected: chosen && agent === a.id },
            [minute, a.name, a.now, a.state, a.doing, a.beats, a.files, a.model, a.acts, a.errors, a.last], () => agentBox(a, s, now));
          add(shown.filter(x => x.parent === a.id), depth + 1);
        }
      };
      add(shown.filter(a => !shown.some(x => x.id === a.parent)), 0);
      if (over.length) place(`${s.id}/+`, { kind: "agent rest", state: "finished", parent: s.id, chat: s.id, depth: 0, selected: false }, over.length, () => [pick(over.length === 1 ? t("1 more finished") : t("{0} more finished", over.length), null, () => select(s.id))]);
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
    const chats = [...nodes.values()].filter(n => n.kind === "chat"), crew = c => chats.filter(x => x.parent === c.id), bosses = chats.filter(c => !c.parent && crew(c).length);
    // With a single chat in charge and room for it, it goes under the lighthouse and its chats around it.
    // With many others that are not its own, their cables would go behind it: then it goes to one side with its chats.
    centre = w >= 1240 && bosses.length === 1 && chats.filter(c => !c.parent).length - 1 <= Math.max(3, crew(bosses[0]).length) ? bosses[0] : null;
    // How many chats it has above, without counting that one: each step goes a little further in.
    const level = c => { let n = 0; for (let b = nodes.get(c.parent); b && b !== centre; b = nodes.get(b.parent)) n++; return Math.min(n, 3); }, INSET = 28;
    const tops = chats.filter(c => c !== centre && !level(c)), family = c => [c, ...crew(c).flatMap(family)];
    const both = w >= 1240 && (tops.length > 1 || !!centre), trunk = centre ? clamp(w * 0.17, 240, 330) : HUB, side = both ? (w - EDGE * 2 - trunk) / 2 : w - EDGE * 2 - HUB;
    const near = clamp(side * 0.115, 46, 120), far = clamp(side * 0.1, 40, 100), rest = side - near - far, wide = Math.min(340, rest * 0.56), narrow = Math.min(280, rest * 0.44);
    const under = c => [...nodes.values()].filter(n => n.chat === c.id && n !== c);
    for (const n of nodes.values()) n.box.style.width = `${n.w = Math.round(n === centre ? trunk : n.kind === "chat" ? wide - level(n) * INSET : n.chat === centre?.id ? trunk - 26 - n.depth * 22 : narrow - n.depth * 22)}px`;
    const measure = () => { for (const n of nodes.values()) n.h = n.box.offsetHeight; };
    const tall = list => list.reduce((sum, n) => sum + n.h, 0) + Math.max(0, list.length - 1) * 12, room = c => Math.max(c.h, tall(under(c))), block = c => family(c).reduce((sum, m) => sum + room(m) + GAP, 0);
    root.classList.remove("tight");
    measure();
    const total = { "-1": 0, 1: 0 };
    for (const c of tops) if (sides.has(c.id)) total[sides.get(c.id)] += block(c);
    for (const c of tops) if (!sides.has(c.id)) { const s = total[1] <= total[-1] ? 1 : -1; sides.set(c.id, s); total[s] += block(c); }
    const sideOf = c => both ? sides.get(c.id) : 1, groups = both ? [-1, 1] : [1];
    // The lighthouse, its cable, the one in charge and the subagents of that one, one below the other.
    const reach = () => {
      column = centre ? 126 + DROP + centre.h + under(centre).reduce((sum, n) => sum + n.h + 12, 0) : 0;
      return Math.max(column, ...groups.map(g => tops.filter(c => sideOf(c) === g).reduce((sum, c) => sum + block(c), 0) - GAP)) + EDGE + FOOT;
    };
    // Chats come and go, and one side can end up with almost everything: when it no longer fits, some of it moves across.
    if (both && reach() > h) for (let i = 0; i < 6; i++) {
      const heavy = total[1] > total[-1] ? 1 : -1, gap = total[heavy] - total[-heavy], c = tops.filter(c => sides.get(c.id) === heavy && !moved.has(c.id) && block(c) < gap * 0.8).sort((a, b) => Math.abs(gap / 2 - block(a)) - Math.abs(gap / 2 - block(b)))[0];
      if (!c) break;
      sides.set(c.id, -heavy);
      total[heavy] -= block(c);
      total[-heavy] += block(c);
    }
    // If it does not fit, each box keeps only what matters. If it still does not, you scroll.
    if (reach() > h) { root.classList.add("tight"); measure(); }
    const high = Math.max(h, reach());
    // On a single side, the spare width is shared out so it does not stick to one edge.
    const middle = both || !chats.length ? w / 2 : EDGE + HUB / 2 + (rest - wide - narrow) * 0.6;
    canvas.style.width = `${w}px`;
    size = { w, h: high };
    for (const g of groups) {
      // Those that hang from the lighthouse go above the ones of the chat in the middle, so their cables do not cross it.
      const mine = tops.filter(c => sideOf(c) === g).sort((a, b) => (a.parent ? 1 : 0) - (b.parent ? 1 : 0)).flatMap(family);
      let y = EDGE + (high - EDGE - FOOT - mine.reduce((sum, c) => sum + room(c) + GAP, -GAP)) / 2;
      for (const c of mine) {
        const list = under(c), all = room(c), from = trunk / 2 + near + level(c) * INSET, x = g > 0 ? middle + from : middle - from - c.w, [dx, dy] = moved.get(c.id) ?? [0, 0];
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
        y += all + GAP;
      }
    }
    me.x = me.tx = middle;
    follow();
    canvas.style.height = `${size.h}px`;
    wires.setAttribute("viewBox", `0 0 ${w} ${size.h}`);
    changed(moved.size > 0);
    // Data arrives every two seconds; the cables are only recalculated if something has moved.
    const now = [w, h, ...[...nodes.values()].map(n => [n.id, n.tx, n.ty, n.w, n.h])].join();
    if (now !== shape || drag) { shape = now; wake(still.matches ? 1 : 260); }
  }
  function aim(n, x, y, side, [dx, dy]) {
    n.side = side;
    n.tx = clamp(x + dx, 4, size.w - n.w - 4);
    n.ty = clamp(y + dy, 4, size.h - n.h - 4);
  }
  function born(n) {
    // A new subagent comes out of its session; what was already there appears in place.
    const from = nodes.get(n.parent) ?? null, comes = me.placed && !still.matches && from?.placed;
    n.x = comes ? from.x : n.tx;
    n.y = comes ? from.y : n.ty;
    n.placed = true;
  }
  /** The lighthouse stays in view even if you scroll, and so does the one in charge. */
  function follow() {
    const at = root.scrollTop + root.clientHeight / 2;
    me.ty = centre ? clamp(at, column / 2 + 12, size.h - column / 2 - 12) - column / 2 + 63 : clamp(at, 90, size.h - 90);
    if (centre) {
      let y = me.ty + 63 + DROP;
      const shift = moved.get(centre.id) ?? [0, 0];
      aim(centre, me.tx - centre.w / 2, y, 1, shift);
      y += centre.h + 12;
      for (const n of nodes.values()) if (n.chat === centre.id && n !== centre) {
        const own = moved.get(n.id) ?? [0, 0];
        aim(n, me.tx - centre.w / 2 + 26 + n.depth * 22, y, 1, [shift[0] + own[0], shift[1] + own[1]]);
        y += n.h + 12;
      }
    }
    settle();
    for (const n of nodes.values()) if (!n.placed) born(n);
    if (!me.placed) { me.y = me.ty; me.placed = true; }
  }
  /** No box ends up on top of another, nor on the lighthouse. The one in your hand rules, then the last ones you moved; the rest make room for them. */
  function settle() {
    const order = [...moved.keys()].reverse(), rank = n => { const own = order.indexOf(n.id), all = order.indexOf(n.chat); return Math.min(own < 0 ? 1e6 : own, all < 0 ? 1e6 : all); };
    const held = n => !!drag?.on && (n === drag.n || (drag.n.kind === "chat" && n.chat === drag.n.id));
    const taken = [{ x: me.tx - 62, y: me.ty - 66, w: 124, h: 152 }], hits = (n, y) => taken.filter(o => n.tx < o.x + o.w + AIR && o.x < n.tx + n.w + AIR && y < o.y + o.h + AIR && o.y < y + n.h + AIR);
    if (moved.size) for (const n of [...nodes.values()].sort((a, b) => held(b) - held(a) || rank(a) - rank(b) || a.ty - b.ty)) {
      if (!held(n) && hits(n, n.ty).length) {
        // The nearest gap, up or down. Down there always is one: the map grows.
        const spots = taken.flatMap(o => [o.y - n.h - AIR, o.y + o.h + AIR]).filter(y => y >= 4 && !hits(n, y).length);
        n.ty = spots.sort((a, b) => Math.abs(a - n.ty) - Math.abs(b - n.ty))[0] ?? n.ty;
      }
      taken.push({ x: n.tx, y: n.ty, w: n.w, h: n.h });
    }
    size.h = Math.max(size.h, ...[...nodes.values()].map(n => n.ty + n.h + 4 > size.h ? n.ty + n.h + FOOT : 0));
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
    const beside = test => { const mates = [...nodes.values()].filter(test).sort((a, b) => a.y - b.y); return (mates.indexOf(n) + 1) / (mates.length + 1); };
    if (n === centre) return [me.x, me.y + 60, n.x + n.w / 2, n.y];
    if (parent && n.kind === "chat") return parent === centre ? [n.side > 0 ? parent.x + parent.w : parent.x, parent.y + parent.h * beside(m => m.kind === "chat" && m.parent === n.parent && m.side === n.side), x, n.y + n.h / 2]
      : [parent.side > 0 ? parent.x + 13 : parent.x + parent.w - 13, parent.y + parent.h, x, n.y + n.h / 2];
    if (!parent) {
      const mates = [...nodes.values()].filter(m => !m.parent && m !== centre && m.side === n.side).sort((a, b) => a.y - b.y), at = (mates.indexOf(n) + 1) / (mates.length + 1);
      return [me.x + n.side * (23 + at * 10), me.y - 34 + at * 96, x, n.y + n.h / 2];
    }
    if (n.depth || parent === centre) return [parent.side > 0 ? parent.x + 11 : parent.x + parent.w - 11, parent.y + parent.h, x, n.y + n.h / 2];
    const mates = [...nodes.values()].filter(m => m.parent === n.parent && m.kind !== "chat").sort((a, b) => a.y - b.y), at = (mates.indexOf(n) + 1) / (mates.length + 1);
    return [parent.side > 0 ? parent.x + parent.w : parent.x, parent.y + parent.h * at, x, n.y + n.h / 2];
  }
  /** A chat below the one that started it: with its cable taut, it goes down the gap on the left and not behind the boxes. */
  const nested = id => { const n = nodes.get(id); return n?.kind === "chat" && !!n.parent && n.parent !== centre?.id; };
  function simulate(id, r, steps) {
    const [ax, ay, bx, by] = r.ends = ends(id, r), far = Math.hypot(bx - ax, by - ay), piece = (id === "suelto" ? 130 : id === centre?.id ? far * 1.01 : nested(id) ? far * 1.002 : far * 1.05 + 16) / (POINTS - 1), loose = r.free || id === "suelto";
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

  // Messages: a letter that goes from one box to another. If no cable joins them, one shows up just for this

  const envelope = () => { const g = make("g", { class: "letter" }); g.append(make("rect", { x: -11, y: -8, width: 22, height: 16, rx: 2.5 }), make("path", { d: "M-10 -6.500L0 1.500 10 -6.500" })); return g; };
  function deliver(from, to, arrived) {
    const a = nodes.get(from), b = nodes.get(to);
    if (!a || !b || still.matches || document.hidden) return setTimeout(arrived, 900);
    const direct = b.parent === from ? ropes.get(to) : a.parent === to ? ropes.get(from) : null, letter = envelope(), group = make("g"), up = a.parent === to;
    let line = direct?.line;
    if (!line?.getAttribute("d")) {
      line = make("path", { class: "note" });
      const [ax, ay, bx, by] = [a.x + a.w / 2, a.y + a.h / 2, b.x + b.w / 2, b.y + b.h / 2], bend = clamp(Math.hypot(bx - ax, by - ay) * 0.22, 30, 130);
      line.setAttribute("d", `M${ax} ${ay}Q${(ax + bx) / 2 + (Math.abs(bx - ax) < 60 ? bend * (a.side || 1) : 0)} ${(ay + by) / 2 - bend} ${bx} ${by}`);
      line.animate([{ opacity: 0 }, { opacity: 1, offset: 0.2 }, { opacity: 1, offset: 0.75 }, { opacity: 0 }], { duration: 1300, fill: "forwards" });
      group.append(line);
    }
    group.append(letter);
    wires.append(group);
    glow(from, "mind", 5);
    const start = performance.now(), long = clamp(line.getTotalLength() * 2.4, 700, 1300);
    const step = t => {
      const part = clamp((t - start) / long, 0, 1), ease = part < 0.5 ? 2 * part * part : 1 - (2 - 2 * part) ** 2 / 2, p = line.getPointAtLength(line.getTotalLength() * (up && direct ? 1 - ease : ease));
      letter.setAttribute("transform", `translate(${p.x.toFixed(1)} ${p.y.toFixed(1)}) scale(${(0.6 + Math.sin(part * Math.PI) * 0.6).toFixed(2)})`);
      if (part < 1 && root.isConnected) return requestAnimationFrame(step);
      letter.remove();
      setTimeout(() => group.remove(), 700);
      glow(to, "mind", 12);
      arrived();
    };
    requestAnimationFrame(step);
  }
  /** A ring that opens around a box: something has just happened there. */
  function glow(id, colour, reach = 10, more = null) {
    const box = nodes.get(id)?.box;
    if (!box || still.matches || document.hidden) return;
    box.animate([{ outline: `2.5px solid var(--${colour})`, outlineOffset: "0px" }, { outline: "2.5px solid transparent", outlineOffset: `${reach}px` }], { duration: 750, easing: "ease-out" });
    if (more) box.animate(more, { duration: 420, easing: "ease-out" });
  }
  const POP = { scale: [0.94, 1.03, 1] }, SHAKE = { rotate: ["0deg", "-1.2deg", "1deg", "-.6deg", "0deg"] };
  function react({ kind, id }) {
    if (kind === "need") glow(id, "hot", 18, SHAKE);
    else if (kind === "error") glow(id, "need", 7, SHAKE);
    else if (kind === "done") glow(id, "ready", 16, POP);
    else if (kind === "agentDone") glow(id, "ready", 8);
    else if (kind === "start" || kind === "launch") glow(id, "busy", 12, POP);
    // The pulse goes up the cable to whoever launched it, or down from there if it has just been launched.
    spark(id, kind !== "start" && kind !== "launch");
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
      // Last in the list: it is the one that rules.
      moved.delete(n.id);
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
        remember("places", [...moved]);
      }
      const placed = drag?.on;
      drag = null;
      // If you let go of it on the lighthouse, it steps aside.
      if (placed) layout();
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
  let calls = 0;
  const insist = setInterval(() => {
    if (!root.isConnected) return clearInterval(insist);
    if (document.hidden) return;
    const waiting = [...nodes.values()].filter(n => n.kind === "chat" && n.state === "need");
    for (const n of waiting) spark(n.id, true);
    // Slower: what they wait for is not up to you.
    if (calls++ % 2) for (const n of nodes.values()) if (n.state === "hold") spark(n.id, true);
    if (waiting.length > 1) { turn++; wake(60); }
  }, 4000);

  return {
    root, update, react, deliver,
    /** Where a box is, from -1 on the left to 1 on the right: it sounds from there. */
    panOf: id => { const n = nodes.get(id); return n && size.w ? clamp((n.x + n.w / 2) / size.w * 2 - 1, -1, 1) : 0; },
    sideOf: id => nodes.get(id)?.side ?? 1,
    tidy() { moved.clear(); remember("places", []); layout(); },
    show(id) { nodes.get(id)?.box.scrollIntoView({ block: "nearest" }); }
  };
}
