import { getLang, t } from "./i18n.js";

export const $ = id => document.getElementById(id);

export function el(tag, cls, ...content) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  n.append(...content.flat(Infinity).filter(c => c != null && c !== false));
  return n;
}
/** Returns whether it could. Some browsers, such as the ones inside other apps, only allow the old way. */
export async function copy(text, page = document) {
  try { await page.defaultView.navigator.clipboard.writeText(text); return true; } catch {}
  const box = page.createElement("textarea"), before = page.activeElement;
  box.value = text;
  box.className = "unseen";
  page.body.append(box);
  box.select();
  const done = page.execCommand("copy");
  box.remove();
  before?.focus?.({ preventScroll: true });
  return done;
}
const paths = {
  need: "M8 1.5a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13M8 4.8v3.8M8 11.2v.1",
  work: "M13.5 7A5.7 5.7 0 0 0 3.2 5M2.5 9a5.7 5.7 0 0 0 10.3 2M3 2v3h3M13 14v-3h-3",
  done: "M3 8.5l3.3 3.3L13 4.8",
  idle: "M13 9.8A5.6 5.6 0 0 1 6.2 3a5.6 5.6 0 1 0 6.800 6.800z",
  close: "M3.500 3.500l9 9M12.500 3.500l-9 9",
  detach: "M6 2.500h6.500a1 1 0 0 1 1 1V9M3.500 5.500h6a1 1 0 0 1 1 1v6a1 1 0 0 1-1 1h-6a1 1 0 0 1-1-1v-6a1 1 0 0 1 1-1zM2.500 8h8",
  back: "M10 3L5 8l5 5",
  next: "M6 3l5 5-5 5",
  grow: "M9.500 2.500h4v4M13.500 2.500l-4.500 4.500M6.500 13.500h-4v-4M2.500 13.500l4.500-4.500",
  search: "M7 2.500a4.500 4.500 0 1 0 0 9 4.500 4.500 0 0 0 0-9M10.300 10.300l3.200 3.200",
  panel: "M3.500 2.500h9a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1h-9a1 1 0 0 1-1-1v-9a1 1 0 0 1 1-1zM6.300 2.500v11M6.300 8h7.200",
  status: "M6 5.500h4v5H6zM1.500 2.500h2.500v3H1.500zM12 2.500h2.500v3H12zM1.500 10.500h2.500v3H1.500zM12 10.500h2.500v3H12zM4 4l2 2.500M12 4l-2 2.500M4 12l2-2.500M12 12l-2-2.500",
  chat: "M9.500 2.500h4v4M13.500 2.500L8 8M6.500 3.500h-3a1 1 0 0 0-1 1v8a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1v-3",
  fold: "M3.500 2.500h9a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1h-9a1 1 0 0 1-1-1v-9a1 1 0 0 1 1-1zM6 2.500v11M11 6l-2 2 2 2",
  tidy: "M2.500 4h11M2.500 8h11M2.500 12h11",
  stats: "M2.500 13.500h11M4 11V8M7 11V3M10 11V6M13 11V4.500",
  plus: "M8 3v10M3 8h10",
  minimize: "M3 12.500h10M8 2.500v7M5 6.500l3 3 3-3",
  bin: "M2.500 4.500h11M6 4.500v-2h4v2M4 4.500l.6 9h6.800l.6-9M6.800 7v4M9.200 7v4",
  todo: "M2.500 4.200l1.300 1.300 2.400-2.600M2.500 11.200l1.300 1.300 2.400-2.600M8.500 4.500h5M8.500 11.500h5",
  copy: "M6.500 5.500h6a1 1 0 0 1 1 1v6a1 1 0 0 1-1 1h-6a1 1 0 0 1-1-1v-6a1 1 0 0 1 1-1zM10.500 5.500v-2a1 1 0 0 0-1-1h-6a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2",
  loud: "M2.500 6v4h2.500l3.500 3v-10L5 6zM10.800 5.800a3 3 0 0 1 0 4.400M12.600 4a5.500 5.500 0 0 1 0 8",
  mute: "M2.500 6v4h2.500l3.500 3v-10L5 6zM11 6.300l3.400 3.400M14.400 6.300L11 9.700",
  settings: "M2.500 5h5.500M11.500 5h2M2.500 11h2M8 11h5.500M9.750 3.250a1.750 1.750 0 1 0 0 3.500 1.750 1.750 0 0 0 0-3.500M6.250 9.250a1.750 1.750 0 1 0 0 3.500 1.750 1.750 0 0 0 0-3.500",
  modules: "M2.500 2.500h4.500v4.500H2.500zM9 2.500h4.500v4.500H9zM2.500 9h4.500v4.500H2.500zM9 9h4.500v4.500H9z"
};
export function icon(name) {
  const make = (tag, attributes) => { const n = document.createElementNS("http://www.w3.org/2000/svg", tag); for (const k in attributes) n.setAttribute(k, attributes[k]); return n; };
  const svg = make("svg", { viewBox: "0 0 16 16", class: "icon", "aria-hidden": "true" });
  svg.append(make("path", { d: paths[name] }));
  return svg;
}

export function ago(now, ms) {
  const m = Math.floor((now - ms) / 60_000);
  return m < 1 ? t("just now") : m < 60 ? `${m} min` : m < 1440 ? `${Math.floor(m / 60)} h` : `${Math.floor(m / 1440)} d`;
}
/** How long ago, with its own words when it has only just happened. */
export const age = (now, ms, fresh, text = "{0}") => now - ms < 60_000 ? t(fresh) : t(text, ago(now, ms));
export function status(s, now) {
  const text = {
    need: () => t("Needs you"),
    hold: () => t("Waiting for “{0}”, {1}", s.holder, ago(now, s.since)),
    done: () => t("Finished, {0}", ago(now, s.since)),
    idle: () => t("Resting, {0}", ago(now, s.since)),
    work: () => s.progress ? t("~{0}%, step {1} of {2}", s.progress.percent, s.progress.step, s.progress.total) : t("Working, {0}", ago(now, s.since))
  }[s.state]();
  return el("div", "status", icon(s.state === "hold" ? "idle" : s.state), el("span", "", text));
}
export const bar = s => s.progress && el("div", "bar", s.steps.map(step => el("i", step.status)));
export const steps = s => el("ul", "steps", s.steps.map(step => el("li", step.status, step.text)));

// What each one is doing, with a different movement so you can tell at a glance.
const moves = {
  think: ["Thinking", ...[0, 60, 120, 180, 240, 300].map(turn => ["M8 7.200V1.700", turn])],
  write: ["Writing", ["M2.500 4h11"], ["M2.500 8h11"], ["M2.500 12h7"]],
  run: ["Running a command", ["M2.800 4l4 4-4 4"], ["M8.500 12.300h5"]],
  look: ["Reading or searching", ["M7 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8M10 10l3 3"]],
  team: ["With its subagents", ["M8 6.900a1.100 1.100 0 1 0 0 2.200 1.100 1.100 0 0 0 0-2.200"], ...[0, 120, 240].map(turn => ["M8 1.700a1 1 0 1 0 0 2 1 1 0 0 0 0-2", turn])],
  wait: ["Waiting for you", ["M8 5.500a2.500 2.500 0 1 0 0 5 2.500 2.500 0 0 0 0-5"], ["M8 5.500a2.500 2.500 0 1 0 0 5 2.500 2.500 0 0 0 0-5"]],
  hold: ["Waiting for the chat that started it", ["M4.200 3h7.600M4.200 13h7.600M5.200 3v1.900L10.800 11.100v1.900M10.800 3v1.900L5.200 11.100v1.900"]],
  done: ["Finished", ["M3 8.500l3.300 3.300L13 4.800"]],
  still: ["Resting", ["M8 5.500a2.500 2.500 0 1 0 0 5 2.500 2.500 0 0 0 0-5"]]
};
// One clock for all of them, ten ticks per second, like Claude's in the terminal. With regular animations
// the browser would draw sixty times per second all day. And if a box is rebuilt, the movement goes on where it was.
const phase = () => `${-Math.floor(performance.now() / 100) * 100 - 50}ms`;
export function tick() {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  setInterval(() => {
    if (document.hidden) return;
    for (const n of document.querySelectorAll(".live, .relay, .bar .in_progress")) n.style.setProperty("--clock", phase());
    for (const n of document.querySelectorAll(".fresh")) n.style.setProperty("--clock", `${n.dataset.at - Date.now()}ms`);
  }, 100);
}
export function live(s) {
  const name = s.state === "need" ? "wait" : s.doing ?? (["done", "finished"].includes(s.state) || s.recent ? "done" : "still"), [label, ...lines] = moves[name];
  const svg = icon("work"), box = el("span", `live ${name}`, svg);
  svg.replaceChildren(...lines.map(([d, turn], i) => {
    const g = document.createElementNS("http://www.w3.org/2000/svg", "g"), p = document.createElementNS("http://www.w3.org/2000/svg", "path");
    if (turn) g.setAttribute("transform", `rotate(${turn} 8 8)`);
    p.setAttribute("d", d);
    p.setAttribute("pathLength", 1);
    p.style.setProperty("--i", i);
    g.append(p);
    return g;
  }));
  box.style.setProperty("--clock", phase());
  box.title = t(label);
  box.setAttribute("role", "img");
  box.setAttribute("aria-label", t(label));
  return box;
}

/** Who it is waiting for, with something on its way there. */
export function relay(s) {
  if (s.state !== "hold") return null;
  const box = el("div", "relay", Array.from({ length: 3 }, (_, i) => { const dot = el("i"); dot.style.setProperty("--i", i); return dot; }), el("span", "", t("Waiting for “{0}”", s.holder)));
  box.title = t("Waiting for “{0}”", s.holder);
  box.style.setProperty("--clock", phase());
  return box;
}

/** Whoever starts other chats goes first and its chats right after. */
export function together(list) {
  const here = new Set(list.map(s => s.id)), family = s => [s, ...list.filter(c => c.boss === s.id).flatMap(family)];
  return list.filter(s => !here.has(s.boss)).flatMap(family);
}
/** Each chat has its own pitch, so you can tell them apart by ear. */
const PITCH = [1, 1.122, 0.891, 1.189, 0.944, 1.06];
export const pitchOf = (list, id) => PITCH[Math.max(0, list.map(s => s.id).sort().indexOf(id.split("/")[0])) % PITCH.length];

/** What it asks of you. Without the bridge, all that is known about a permission is what it was about to do. */
export const wants = s => s.need && (s.need.kind === "permission" && !s.request && s.need.text !== t("Needs your approval") ? t("Asks for permission: {0}", s.need.text) : s.need.text);

/** What it did each minute over the last half hour: you can tell it is alive without reading anything. */
export function pulse(beats) {
  const top = Math.max(4, ...beats), box = el("div", "beats", beats.map(n => { const i = el("i", n ? "on" : ""); if (n) i.style.height = `${20 + n / top * 80}%`; return i; }));
  box.title = t("What it did each minute over the last half hour");
  return box;
}
/** payment.ts, cart.ts and 3 more */
export function named(files, total, max) {
  const names = files.slice(0, max).map(f => f[0]), rest = Math.max(total, files.length) - names.length;
  return names.length > 0 && (rest > 0 ? t("{0} and {1} more", names.join(", "), rest) : names.length > 1 ? t("{0} and {1}", names.slice(0, -1).join(", "), names.at(-1)) : names[0]);
}

/** What changes in the header and in the tab depending on how many need you. */
export function count(cards) {
  const waiting = cards.filter(c => c.state === "need").length;
  return { total: cards.length === 1 ? t("1 session") : t("{0} sessions", cards.length), waiting,
    text: !waiting ? t("Nothing needs you") : waiting === 1 ? t("1 needs you") : t("{0} need you", waiting) };
}

const names = { work: "Working", need: "Waiting for you", pause: "Paused", done: "Finished" };
export const clock = ms => new Date(ms).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
export function lane(s, now, hours) {
  const box = el("div", "lane"), start = now - hours * 3600_000;
  for (const [kind, from, to] of s.spans) {
    const a = Math.max(from, start), b = Math.min(to || now, now);
    if (b <= a) continue;
    const span = el("div", `span ${kind}`);
    span.style.left = `${(a - start) / (now - start) * 100}%`;
    span.style.width = `${(b - a) / (now - start) * 100}%`;
    span.title = t("{0}, from {1} to {2}", t(names[kind]), clock(from), to ? clock(to) : t("now"));
    box.append(span);
  }
  return box;
}

const number = (n, digits) => n.toLocaleString(getLang(), { maximumFractionDigits: digits });
export const amount = n => n >= 1e6 ? `${number(n / 1e6, 1)} M` : n >= 1000 ? `${number(n / 1000, 0)} k` : `${n}`;

// Plan limits

/** "at 22:20", "tomorrow at 9:00" or "on Friday at 14:00". */
function when(ms, now) {
  const day = d => new Date(d).setHours(0, 0, 0, 0), days = Math.round((day(ms) - day(now)) / 86_400_000);
  return days < 1 ? t("at {0}", clock(ms)) : days === 1 ? t("tomorrow at {0}", clock(ms)) : t("on {0} at {1}", new Date(ms).toLocaleDateString(getLang(), { weekday: "long" }), clock(ms));
}
const limitName = l => l.kind === "session" ? t("5 hours") : l.kind === "weekly_all" ? t("Week") : l.only ? t("Week, {0} only", l.only) : l.kind.replaceAll("_", " ");
/** The 5 hours, or whichever is about to run out. */
export const tightest = limits => limits.filter(l => l.low).sort((a, b) => b.used - a.used)[0] ?? limits[0];
/** The wheel that shows how much of a limit is gone, inside the button that explains it. */
export function drawWheel(button, limit) {
  const svg = icon("work"), ring = cls => { const c = document.createElementNS("http://www.w3.org/2000/svg", "circle"); for (const [k, v] of Object.entries({ class: cls, cx: 8, cy: 8, r: 6.2, pathLength: 100 })) c.setAttribute(k, v); return c; }, used = ring("used");
  svg.setAttribute("class", `wheel${limit?.low ? " low" : ""}`);
  used.setAttribute("stroke-dasharray", `${limit?.used ?? 0} 100`);
  svg.replaceChildren(ring("rail"), ...(limit?.used ? [used] : []));
  button.title = limit ? t("{0}: {1}% used", limitName(limit), limit.used) : t("Plan limits");
  button.setAttribute("aria-label", t("Plan limits. {0}", button.title));
  button.replaceChildren(svg);
}
export const limitRows = (limits, now) => limits.map(l => {
  const fill = el("i"), box = el("div", l.low ? "limit low" : "limit", el("div", "row", el("span", "", limitName(l)), el("b", "", t("{0}%", l.used))), el("div", "tank", fill), l.resets && el("p", "soft", t("Resets {0}", when(l.resets, now))));
  fill.style.width = `${l.used}%`;
  box.title = [t("{0}% left", 100 - l.used), l.resets && t("Resets {0}", when(l.resets, now))].filter(Boolean).join(". ");
  return box;
});
