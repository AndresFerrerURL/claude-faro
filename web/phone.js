import { setLang, t, translatePage } from "./i18n.js";
import { $, age, ago, amount, bar, drawWheel, el, icon, limitRows, live, pitchOf, pulse, relay, steps, tick, tightest, together, wants } from "./common.js";
import { audible, changes, small } from "./events.js";
import { sound } from "./sound.js";

const VIEWS = ["panel", "status", "stats"];
let data = null, view = "panel", open = null, last = "";
try { view = VIEWS.find(v => v === localStorage.getItem("view")) ?? view; } catch {}

const button = (cls, ...content) => { const b = el("button", cls, ...content); b.type = "button"; return b; };
const active = () => together(data.sessions.filter(s => s.state !== "idle" || s.recent)), find = id => data.sessions.find(s => s.id === id);
/** Answering happens in the Claude app, if the session is connected to Remote Control. Here you only look. */
function chat(s) {
  if (!/^https:\/\/claude\.ai\/code\/\w+$/.test(s.remote ?? "")) return el("p", "hint", t("To open it here, connect it to Remote Control on your computer."));
  const a = el("a", "go", icon("chat"), s.state === "need" ? t("Answer in Claude") : t("Open in Claude"));
  a.href = s.remote;
  return a;
}

// Panel

const when = s => el("span", "soft", s.state === "done" ? t("finished") : age(data.now, s.since, "now"));
const facts = s => el("div", "foot", [find(s.boss) && `↳ ${find(s.boss).title}`, s.project, s.model, s.context > 0 && t("{0} context", amount(s.context))].filter(Boolean).map(f => el("span", "", f)));
const waiting = s => el("article", "card is-need", el("div", "head", live(s), el("b", "", s.title), when(s)), el("p", "say", wants(s)), chat(s));
function card(s) {
  const on = open === s.id, head = button("tap", el("div", "head", live(s), el("b", "", s.title), when(s)), el("p", "say", s.now), bar(s), relay(s), s.state === "work" && pulse(s.beats),
    s.agents.length > 0 && el("ul", "helpers", s.agents.map(a => el("li", "", live(a), el("span", "", a.name)))));
  head.setAttribute("aria-expanded", on);
  head.dataset.id = s.id;
  head.onclick = () => { open = on ? null : s.id; draw(); };
  return el("article", `card is-${s.state}`, head, on && el("div", "more", s.steps.length > 0 && steps(s), chat(s)), facts(s));
}
/** Only the questions: you answer in the chat, like everything else here. What holds something up goes first. */
function toDecide() {
  const chats = data.sessions.filter(s => s.decisions.length).sort((a, b) => b.decisions.some(d => d.blocks) - a.decisions.some(d => d.blocks)), many = chats.reduce((n, s) => n + s.decisions.length, 0);
  return many > 0 && el("section", "", el("h2", "", t("To decide"), el("span", "", String(many))), chats.map(s => el("article", "card decide", el("p", "soft", s.title),
    el("ul", "", [...s.decisions].sort((a, b) => b.blocks - a.blocks).map(d => el("li", "", el("b", "", d.text), d.blocks && el("span", "blocks", t("Holds something up"))))), chat(s))));
}
const part = (title, list, make) => list.length > 0 && el("section", "", el("h2", "", title, el("span", "", String(list.length))), list.map(make));
function panel() {
  const all = active(), rest = data.sessions.filter(s => !all.includes(s)), need = all.filter(s => s.state === "need").sort((a, b) => a.since - b.since);
  return [
    part(t("Needs attention"), need, waiting), toDecide(), part(t("Live"), all.filter(s => ["work", "hold"].includes(s.state)), card), part(t("Finished"), all.filter(s => !["need", "work", "hold"].includes(s.state)), card),
    rest.length > 0 && el("section", "", el("h2", "", t("Resting"), el("span", "", String(rest.length))), el("ul", "resting", rest.map(s => el("li", "", el("span", "", s.title), el("span", "soft", ago(data.now, s.since))))))
  ];
}

// Status: the map of the big page, stood on end. Cables hang from the lighthouse and turn into each session.

function tower() {
  const make = (tag, attributes) => { const n = document.createElementNS("http://www.w3.org/2000/svg", tag); for (const k in attributes) n.setAttribute(k, attributes[k]); return n; };
  const svg = make("svg", { viewBox: "156 74 200 384", class: "tower", "aria-hidden": "true" });
  svg.append(make("path", { class: "body", d: "M206 214h100l28 206H178zM196 184h120v22H196zM256 78l50 42H206zM160 432h192v24H160z" }), make("path", { class: "bands", d: "M199 266h114l6 44H193zM188 354h136l6 44H182z" }), make("path", { class: "lamp", d: "M216 128h80v48h-80z" }));
  return svg;
}
function map() {
  const all = active(), level = s => { let n = 0; for (let b = all.find(x => x.id === s.boss); b; b = all.find(x => x.id === b.boss)) n++; return Math.min(n, 3); }, box = (s, cls, ...content) => { const n = el("div", `node ${cls} is-${s.state}`, el("div", "head", live(s), el("b", "", s.title ?? s.name), el("span", "soft", s.title ? when(s) : ago(data.now, s.started))), ...content); n.item = s; return n; };
  const helpers = (s, parent, depth) => s.agents.filter(a => (s.agents.some(x => x.id === a.parent) ? a.parent : null) === parent).flatMap(a => { const n = box(a, "agent"); n.style.setProperty("--depth", level(s) + depth); n.boss = parent; n.owner = s.id; return [n, ...helpers(s, a.id, depth + 1)]; });
  const lamp = all.some(s => s.state === "need");
  return el("div", `map${lamp ? " lit" : ""}`, el("div", "hub", tower(), el("p", "", all.length ? t("Every cable is a session. A pulse is something it has just done.") : t("Nothing running"))),
    all.flatMap(s => { const n = box(s, "session", el("p", "say", wants(s) ?? s.now), bar(s), relay(s), s.state === "need" && chat(s)); n.style.setProperty("--depth", level(s)); return [n, ...helpers(s, null, 0)]; }));
}
/** The cables are drawn once the boxes have their size. */
function wire() {
  const root = document.querySelector(".map"), make = (tag, attributes) => { const n = document.createElementNS("http://www.w3.org/2000/svg", tag); for (const k in attributes) n.setAttribute(k, attributes[k]); return n; };
  if (!root) return;
  root.querySelector(".wires")?.remove();
  const at = root.getBoundingClientRect(), svg = make("svg", { class: "wires", "aria-hidden": "true", width: at.width, height: at.height }), nodes = [...root.querySelectorAll(".node")], sessions = nodes.filter(n => !n.owner), above = n => n.owner ? nodes.find(m => n.boss ? m.item.id === n.boss && m.owner === n.owner : m.item.id === n.owner && !m.owner) : sessions.find(m => m.item.id === n.item.boss), tops = sessions.filter(n => !above(n));
  const place = n => { const r = n.getBoundingClientRect(); return { x: r.left - at.left, y: r.top - at.top, h: r.height }; }, foot = root.querySelector(".tower").getBoundingClientRect(), gap = Math.min(7, 30 / tops.length);
  // With many, thinner: they must not melt into one.
  root.style.setProperty("--thick", `${Math.min(3.5, gap * 0.62)}px`);
  for (const n of nodes) {
    const to = place(n), boss = above(n), from = boss && place(boss), i = tops.indexOf(n);
    // The first one gets the inner cable, so that none has to cross another.
    const x = boss ? from.x + 14 : foot.left - at.left + foot.width / 2 + ((tops.length - 1) / 2 - i) * gap, y = boss ? from.y + from.h : foot.bottom - at.top - 3, end = to.y + Math.min(24, to.h / 2), r = Math.min(14, to.x - x, end - y);
    const d = `M${x} ${y}V${end - r}Q${x} ${end} ${x + r} ${end}H${to.x}`, g = make("g", { class: `cable is-${n.item.state}` }), spark = make("path", { class: "spark", d });
    g.append(make("path", { class: "line", d }), make("circle", { cx: x, cy: y, r: 4 }), make("circle", { cx: to.x, cy: end, r: 4 }), spark);
    svg.append(g);
    n.line = g.querySelector(".line");
    n.spark = up => {
      if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      const long = spark.getTotalLength();
      spark.setAttribute("stroke-dasharray", `18 ${long * 2}`);
      spark.animate([{ strokeDashoffset: up ? -long : 18, opacity: 1 }, { strokeDashoffset: up ? 18 : -long, opacity: 1 }], { duration: Math.min(1100, Math.max(420, long * 2.6)) });
    };
  }
  root.prepend(svg);
}
setInterval(() => { if (!document.hidden) for (const n of document.querySelectorAll(".node.session.is-need")) n.spark?.(true); }, 4000);
addEventListener("resize", wire);

const nodeOf = id => [...document.querySelectorAll(".node")].find(n => (n.owner ? `${n.owner}/${n.item.id}` : n.item.id) === id);
/** A letter that goes from one chat to another: along the cable that joins them or, if there is none, down the margin. */
function deliver(from, to, arrived) {
  const a = nodeOf(from), b = nodeOf(to), root = document.querySelector(".map");
  if (!a?.line || !b?.line || matchMedia("(prefers-reduced-motion: reduce)").matches) return setTimeout(arrived, 900);
  const make = (tag, attributes) => { const n = document.createElementNS("http://www.w3.org/2000/svg", tag); for (const k in attributes) n.setAttribute(k, attributes[k]); return n; };
  const up = a.item.boss === to, direct = up ? a.line : b.item.boss === from ? b.line : null, at = root.getBoundingClientRect(), over = make("svg", { class: "wires", "aria-hidden": "true", width: at.width, height: at.height }), letter = make("g", { class: "letter" });
  let line = direct;
  if (!line) {
    const side = n => { const r = n.getBoundingClientRect(); return [r.left - at.left, r.top - at.top + Math.min(24, r.height / 2)]; }, [ax, ay] = side(a), [bx, by] = side(b), out = Math.max(8, Math.min(ax, bx) - 34);
    over.append(line = make("path", { class: "note", d: `M${ax} ${ay}C${out} ${ay} ${out} ${by} ${bx} ${by}` }));
  }
  letter.append(make("rect", { x: -11, y: -8, width: 22, height: 16, rx: 2.5 }), make("path", { d: "M-10 -6.500L0 1.500 10 -6.500" }));
  over.append(letter);
  root.append(over);
  glow(a, "mind");
  const start = performance.now(), whole = line.getTotalLength(), long = Math.min(1300, Math.max(700, whole * 2.4));
  const step = now => {
    const part = Math.min(1, Math.max(0, (now - start) / long)), ease = part < 0.5 ? 2 * part * part : 1 - (2 - 2 * part) ** 2 / 2, p = line.getPointAtLength(whole * (up && direct ? 1 - ease : ease));
    letter.setAttribute("transform", `translate(${p.x} ${p.y}) scale(${0.6 + Math.sin(part * Math.PI) * 0.6})`);
    if (part < 1 && root.isConnected) return requestAnimationFrame(step);
    over.remove();
    glow(nodeOf(to), "mind");
    arrived();
  };
  requestAnimationFrame(step);
}
const glow = (n, colour) => { if (n && !matchMedia("(prefers-reduced-motion: reduce)").matches) n.animate([{ outline: `2.5px solid var(--${colour})`, outlineOffset: "0px" }, { outline: "2.5px solid transparent", outlineOffset: "10px" }], { duration: 750, easing: "ease-out" }); };
const GLOWS = { need: "hot", error: "need", done: "ready", start: "busy", launch: "busy" };

/** What has happened since last time, spread out over the wait until the next one. Each thing moves and sounds at once. */
function happen(before) {
  // Finished subagents do not travel to the phone: the ones that are no longer there have finished.
  const board = (all, old = []) => ({ projects: [{ cards: all.map(s => ({ ...s, stamp: s.need && `${s.since} ${s.need.text}`, agents: [...s.agents, ...(old.find(o => o.id === s.id)?.agents ?? []).filter(a => !s.agents.some(x => x.id === a.id)).map(a => ({ ...a, state: "finished" }))] })) }] });
  const events = changes(board(before), board(data.sessions, before)), inMap = view === "status", heard = new Set(audible(events).filter(e => inMap || e.kind === "need" || e.kind === "done"));
  let turn = 0;
  for (const e of events.slice(0, 40)) setTimeout(() => {
    const tell = (name, id) => { if (heard.has(e)) sound.tell(name, { tune: pitchOf(data.sessions, id) }); };
    if (e.kind === "message") { tell("send", e.id); return deliver(e.id, e.to, () => tell("arrive", e.to)); }
    const n = nodeOf(e.id);
    if (GLOWS[e.kind]) glow(n, GLOWS[e.kind]);
    n?.spark?.(e.kind !== "start" && e.kind !== "launch");
    tell(e.kind, e.id);
  }, heard.has(e) || !small(e) ? Math.min(turn++ * 190, 1800) : Math.random() * 1800);
}
/** Off until you turn it on: phones do not let a page make a sound until you touch it. */
function ear() {
  const on = sound.ear, label = on ? t("Silence your sessions") : t("Hear your sessions");
  $("ear").replaceChildren(icon(on ? "loud" : "mute"));
  $("ear").title = label;
  $("ear").setAttribute("aria-label", label);
  $("ear").setAttribute("aria-pressed", on);
}

// Stats: the last seven days in three figures, twenty weeks of squares and where the time went

const span = m => m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 && m < 6000 ? ` ${m % 60} min` : ""}`;
function stats() {
  if (!data.stats) return el("p", "empty", t("Counting…"));
  const { days, minutes, asks, lines, projects, first } = data.stats, some = days.filter(Boolean).sort((a, b) => a - b), steps = [0.25, 0.5, 0.8].map(q => some[Math.floor((some.length - 1) * q)] ?? 0), top = projects[0]?.[1] ?? 1, [y, m, d] = first.split("-").map(Number);
  const figure = (value, label) => el("div", "", el("b", "", value), el("span", "", label));
  // The first square goes on its day of the week.
  const squares = days.map((v, i) => { const n = el("i", v ? `n${1 + steps.filter(s => v > s).length}` : ""); if (!i) n.style.gridRow = (new Date(y, m - 1, d, 12).getDay() + 6) % 7 + 1; return n; }), map = el("div", "squares", squares);
  map.setAttribute("role", "img");
  map.setAttribute("aria-label", t("{0} active days in the last 20 weeks", some.length));
  return [el("section", "", el("h2", "", t("The last 7 days")), el("div", "figures", figure(span(minutes), t("Time at work")), figure(String(asks), t("Your messages")), figure(amount(lines), t("Lines written")))),
    el("section", "", el("h2", "", t("20 weeks"), el("span", "", t("{0} active days", some.length))), map),
    projects.length > 0 && el("section", "", el("h2", "", t("Where the time went"), el("span", "", t("last 7 days"))), projects.map(([name, n]) => { const bar = el("i"); bar.style.width = `${Math.max(1, n / top * 100)}%`; return el("div", "where", el("div", "head", el("b", "", name), el("span", "soft", span(n))), bar); }))];
}

function draw() {
  const all = active(), need = all.filter(s => s.state === "need").length, work = all.filter(s => s.state === "work").length, { limits } = data.plan;
  $("count").textContent = need ? need === 1 ? t("1 needs you") : t("{0} need you", need) : work ? t("{0} working", work) : all.length ? t("All done") : t("Nothing running");
  $("count").className = need ? "on" : "";
  $("need").textContent = data.sessions.length === 1 ? t("1 session") : t("{0} sessions", data.sessions.length);
  ear();
  $("mark").src = need ? "icon-need.svg" : "icon.svg";
  $("plan").hidden = !limits.length;
  if (limits.length) drawWheel($("plan"), tightest(limits));
  $("limits").replaceChildren(...limitRows(limits, data.now));
  for (const b of document.querySelectorAll("[data-view]")) { if (b.dataset.view === view) b.setAttribute("aria-current", "page"); else b.removeAttribute("aria-current"); }
  const focus = document.activeElement?.dataset?.id;
  $("main").replaceChildren(...(data.sessions.length || (view === "stats" && data.stats) ? [{ panel, status: map, stats }[view]()].flat(Infinity).filter(Boolean) : [el("p", "empty", t("No recent sessions on your computer."))]));
  if (view === "status") wire();
  if (focus) [...document.querySelectorAll("[data-id]")].find(b => b.dataset.id === focus)?.focus({ preventScroll: true });
}

async function load() {
  if (document.hidden) return;
  try {
    const r = await fetch("data", { signal: AbortSignal.timeout(5000), cache: "no-store" });
    if (!r.ok) throw new Error(r.status);
    const before = data;
    data = await r.json();
    // What you have chosen in Settings, on the computer, goes for here too.
    sound.follow(data.sound, async name => { const r = await fetch(`sound-${name}`); if (!r.ok) throw new Error(); return r.arrayBuffer(); });
    if (setLang(data.lang)) translatePage();
    document.body.classList.remove("stale");
    // Only redraws if something visible changes, so what you are touching does not move.
    const now = JSON.stringify([data.sessions, data.plan, data.lang, data.stats]) + Math.floor(data.now / 60_000);
    if (now !== last) { last = now; draw(); }
    if (before && data.now - before.now < 15_000) happen(before.sessions);
  } catch {
    document.body.classList.add("stale");
    $("count").className = "";
    $("count").textContent = t("No connection");
    $("need").textContent = t("Is the computer on and on the same network?");
    last = "";
  }
}

// Here it starts off, unlike on the computer.
if (localStorage.getItem("ear") === null) sound.listen(false);
translatePage();
for (const b of document.querySelectorAll("[data-view]")) {
  b.prepend(icon(b.dataset.view));
  b.onclick = () => { view = b.dataset.view; try { localStorage.setItem("view", view); } catch {} scrollTo(0, 0); if (data) draw(); };
}
$("ear").onclick = () => { sound.listen(!sound.ear); ear(); if (sound.ear) sound.tell("arrive", { test: true }); };
$("plan").onclick = () => { const box = $("limits"); box.hidden = !box.hidden; $("plan").setAttribute("aria-expanded", !box.hidden); if (view === "status") wire(); };
document.addEventListener("visibilitychange", load);
tick();
load();
setInterval(load, 3000);
