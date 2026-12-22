import { setLang, t, translatePage } from "./i18n.js";
import { $, age, ago, amount, bar, drawWheel, el, icon, lane, legend, limitRows, live, pulse, steps, tick, tightest, wants } from "./common.js";

const HOURS = 3, VIEWS = ["panel", "status", "timeline"];
let data = null, view = "panel", open = null, last = "";
try { view = VIEWS.find(v => v === localStorage.getItem("view")) ?? view; } catch {}

const button = (cls, ...content) => { const b = el("button", cls, ...content); b.type = "button"; return b; };
const active = () => data.sessions.filter(s => s.state !== "idle" || s.recent);
/** Answering happens in the Claude app, if the session is connected to Remote Control. Here you only look. */
function chat(s) {
  if (!/^https:\/\/claude\.ai\/code\/\w+$/.test(s.remote ?? "")) return el("p", "hint", t("To open it here, connect it to Remote Control on your computer."));
  const a = el("a", "go", icon("chat"), s.state === "need" ? t("Answer in Claude") : t("Open in Claude"));
  a.href = s.remote;
  return a;
}

// Panel

const when = s => el("span", "soft", s.state === "done" ? t("finished") : age(data.now, s.since, "now"));
const facts = s => el("div", "foot", [s.project, s.model, s.context > 0 && t("{0} context", amount(s.context))].filter(Boolean).map(f => el("span", "", f)));
const waiting = s => el("article", "card is-need", el("div", "head", live(s), el("b", "", s.title), when(s)), el("p", "say", wants(s)), chat(s));
function card(s) {
  const on = open === s.id, head = button("tap", el("div", "head", live(s), el("b", "", s.title), when(s)), el("p", "say", s.now), bar(s), s.state === "work" && pulse(s.beats),
    s.agents.length > 0 && el("ul", "helpers", s.agents.map(a => el("li", "", live(a), el("span", "", a.name)))));
  head.setAttribute("aria-expanded", on);
  head.dataset.id = s.id;
  head.onclick = () => { open = on ? null : s.id; draw(); };
  return el("article", `card is-${s.state}`, head, on && el("div", "more", s.steps.length > 0 && steps(s), chat(s)), facts(s));
}
const part = (title, list, make) => list.length > 0 && el("section", "", el("h2", "", title, el("span", "", String(list.length))), list.map(make));
function panel() {
  const all = active(), rest = data.sessions.filter(s => !all.includes(s)), need = all.filter(s => s.state === "need").sort((a, b) => a.since - b.since);
  return [
    part(t("Needs attention"), need, waiting), part(t("Live"), all.filter(s => s.state === "work"), card), part(t("Finished"), all.filter(s => !["need", "work"].includes(s.state)), card),
    rest.length > 0 && el("section", "", el("h2", "", t("Resting"), el("span", "", String(rest.length))), el("ul", "resting", rest.map(s => el("li", "", el("span", "", s.title), el("span", "soft", ago(data.now, s.since))))))
  ];
}

// Status: the map of the big page, stood on end. Cables hang from the lighthouse and turn into each session.

const seen = new Map();
function tower() {
  const make = (tag, attributes) => { const n = document.createElementNS("http://www.w3.org/2000/svg", tag); for (const k in attributes) n.setAttribute(k, attributes[k]); return n; };
  const svg = make("svg", { viewBox: "156 74 200 384", class: "tower", "aria-hidden": "true" });
  svg.append(make("path", { class: "body", d: "M206 214h100l28 206H178zM196 184h120v22H196zM256 78l50 42H206zM160 432h192v24H160z" }), make("path", { class: "bands", d: "M199 266h114l6 44H193zM188 354h136l6 44H182z" }), make("path", { class: "lamp", d: "M216 128h80v48h-80z" }));
  return svg;
}
function map() {
  const all = active(), box = (s, cls, ...content) => { const n = el("div", `node ${cls} is-${s.state}`, el("div", "head", live(s), el("b", "", s.title ?? s.name), el("span", "soft", s.title ? when(s) : ago(data.now, s.started))), ...content); n.item = s; return n; };
  const helpers = (s, parent, depth) => s.agents.filter(a => (s.agents.some(x => x.id === a.parent) ? a.parent : null) === parent).flatMap(a => { const n = box(a, "agent"); n.style.setProperty("--depth", depth); n.boss = parent; n.owner = s.id; return [n, ...helpers(s, a.id, depth + 1)]; });
  const lamp = all.some(s => s.state === "need");
  return el("div", `map${lamp ? " lit" : ""}`, el("div", "hub", tower(), el("p", "", all.length ? t("Every cable is a session. A pulse is something it has just done.") : t("Nothing running"))),
    all.flatMap(s => [box(s, "session", el("p", "say", wants(s) ?? s.now), bar(s), s.state === "need" && chat(s)), ...helpers(s, null, 0)]));
}
/** The cables are drawn once the boxes have their size. */
function wire() {
  const root = document.querySelector(".map"), make = (tag, attributes) => { const n = document.createElementNS("http://www.w3.org/2000/svg", tag); for (const k in attributes) n.setAttribute(k, attributes[k]); return n; };
  if (!root) return;
  root.querySelector(".wires")?.remove();
  const at = root.getBoundingClientRect(), svg = make("svg", { class: "wires", "aria-hidden": "true", width: at.width, height: at.height }), nodes = [...root.querySelectorAll(".node")], sessions = nodes.filter(n => !n.owner);
  const place = n => { const r = n.getBoundingClientRect(); return { x: r.left - at.left, y: r.top - at.top, h: r.height }; }, foot = root.querySelector(".tower").getBoundingClientRect(), gap = Math.min(7, 30 / sessions.length);
  for (const n of nodes) {
    const to = place(n), boss = n.owner && nodes.find(m => n.boss ? m.item.id === n.boss && m.owner === n.owner : m.item.id === n.owner && !m.owner), from = boss && place(boss), i = sessions.indexOf(n);
    // The first session gets the inner cable, so that none has to cross another.
    const x = boss ? from.x + 14 : foot.left - at.left + foot.width / 2 + ((sessions.length - 1) / 2 - i) * gap, y = boss ? from.y + from.h : foot.bottom - at.top - 3, end = to.y + Math.min(24, to.h / 2), r = Math.min(14, to.x - x, end - y);
    const d = `M${x} ${y}V${end - r}Q${x} ${end} ${x + r} ${end}H${to.x}`, g = make("g", { class: `cable is-${n.item.state}` }), spark = make("path", { class: "spark", d });
    g.append(make("path", { class: "line", d }), make("circle", { cx: x, cy: y, r: 4 }), make("circle", { cx: to.x, cy: end, r: 4 }), spark);
    svg.append(g);
    const id = `${n.owner ?? ""}/${n.item.id}`, before = seen.get(id);
    n.spark = () => {
      if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      const long = spark.getTotalLength();
      spark.setAttribute("stroke-dasharray", `18 ${long * 2}`);
      spark.animate([{ strokeDashoffset: -long, opacity: 1 }, { strokeDashoffset: 18, opacity: 1 }], { duration: Math.min(1100, Math.max(420, long * 2.6)) });
    };
    if (before != null && n.item.acts > before) requestAnimationFrame(n.spark);
    seen.set(id, n.item.acts);
  }
  root.prepend(svg);
}
setInterval(() => { if (!document.hidden) for (const n of document.querySelectorAll(".node.session.is-need")) n.spark?.(); }, 4000);
addEventListener("resize", wire);

// Timeline

const timeline = () => el("div", "lanes", el("div", "hours", el("span", "", t("{0} h ago", HOURS)), el("span", "", t("Now"))),
  data.sessions.map(s => el("div", "row", el("div", "head", live(s), el("b", "", s.title), el("span", "soft", s.project)), lane(s, data.now, HOURS))), legend());

function draw() {
  const all = active(), need = all.filter(s => s.state === "need").length, work = all.filter(s => s.state === "work").length, { limits } = data.plan;
  $("count").textContent = need ? need === 1 ? t("1 needs you") : t("{0} need you", need) : work ? t("{0} working", work) : all.length ? t("All done") : t("Nothing running");
  $("count").className = need ? "on" : "";
  $("need").textContent = data.sessions.length === 1 ? t("1 session") : t("{0} sessions", data.sessions.length);
  $("mark").src = need ? "icon-need.svg" : "icon.svg";
  $("plan").hidden = !limits.length;
  if (limits.length) drawWheel($("plan"), tightest(limits));
  $("limits").replaceChildren(...limitRows(limits, data.now));
  for (const b of document.querySelectorAll("[data-view]")) { if (b.dataset.view === view) b.setAttribute("aria-current", "page"); else b.removeAttribute("aria-current"); }
  const focus = document.activeElement?.dataset?.id;
  $("main").replaceChildren(...(data.sessions.length ? [{ panel, status: map, timeline }[view]()].flat(Infinity).filter(Boolean) : [el("p", "empty", t("No recent sessions on your computer."))]));
  if (view === "status") wire();
  if (focus) [...document.querySelectorAll("[data-id]")].find(b => b.dataset.id === focus)?.focus({ preventScroll: true });
}

async function load() {
  if (document.hidden) return;
  try {
    const r = await fetch("data", { signal: AbortSignal.timeout(5000), cache: "no-store" });
    if (!r.ok) throw new Error(r.status);
    data = await r.json();
    if (setLang(data.lang)) translatePage();
    document.body.classList.remove("stale");
    // Only redraws if something visible changes, so what you are touching does not move.
    const now = JSON.stringify([data.sessions, data.plan, data.lang]) + Math.floor(data.now / 60_000);
    if (now !== last) { last = now; draw(); }
  } catch {
    document.body.classList.add("stale");
    $("count").className = "";
    $("count").textContent = t("No connection");
    $("need").textContent = t("Is the computer on and on the same network?");
    last = "";
  }
}

translatePage();
for (const b of document.querySelectorAll("[data-view]")) {
  b.prepend(icon(b.dataset.view));
  b.onclick = () => { view = b.dataset.view; try { localStorage.setItem("view", view); } catch {} scrollTo(0, 0); if (data) draw(); };
}
$("plan").onclick = () => { const box = $("limits"); box.hidden = !box.hidden; $("plan").setAttribute("aria-expanded", !box.hidden); if (view === "status") wire(); };
document.addEventListener("visibilitychange", load);
tick();
load();
setInterval(load, 3000);
