import { LANGS, getLang, setLang, t, translatePage } from "./i18n.js";
import { $, age, ago, amount, bar, clock as time, copy as clip, count, drawWheel, el, icon, lane, limitRows, live, pitchOf, pulse, relay, status, steps, tick, tightest, together, wants } from "./common.js";
import { flush, recall, remember, restore } from "./memory.js";
import { audible, changes, small } from "./events.js";
import { answering } from "./answer.js";
import { ask as question, asking } from "./ask.js";
import { resizable, squeeze } from "./sizes.js";
import { sound, voice } from "./sound.js";
import { statsPage } from "./stats.js";
import { statusMap } from "./status.js";
import { lists } from "./todo.js";

// The key arrives once in the URL, after the #, and stays in this browser.
if (location.hash.length > 30) {
  localStorage.setItem("faro", location.hash.slice(1));
  history.replaceState(null, "", location.pathname + location.search);
}
const key = localStorage.getItem("faro"), query = new URLSearchParams(location.search), alone = query.get("session");
const PARTS = { needs: "Needs attention", decide: "To decide", done: "Finished, not seen", plan: "Plan limits", usage: "Usage", wall: "Live", todo: "To do", files: "Edited files" };
/** The ones that are off until you turn them on. */
const EXTRAS = new Set(["todo"]);
const VIEWS = ["panel", "status", "stats", "todo", "settings", "about"];
let board = null, now = 0, selected = alone, agent = null, map = null, pip = null, composing = false;
let view = alone ? "session" : VIEWS.find(v => v === query.get("view")) ?? "panel";
let hidden = new Set(), unfolded = new Set();
/** A window opened for one thing stays on it and does not change where the main one was. */
const main = !alone && !query.has("view");
/** Leaves everything as it was the last time. */
function resume() {
  hidden = new Set(recall("hidden", []));
  unfolded = new Set(recall("unfolded", []));
  fold(recall("folded", false));
  if (!main) return;
  view = VIEWS.find(v => v === recall("view", "panel")) ?? "panel";
  [selected = null, agent = null] = view === "status" ? recall("chat", null) ?? [] : [];
}
const sendPrefs = prefs => fetch("/api/act", { method: "POST", keepalive: true, headers: { "content-type": "application/json", "x-faro-key": key }, body: JSON.stringify({ type: "prefs", prefs }) }).then(r => r.ok, () => false);
const answered = new Set(), drafts = new Map(), badge = el("span", "badge");

/** Once after each update: what there is that is off until you want it. */
function news() {
  const { news: some, rules } = board.settings, old = document.querySelector(".news");
  if (!some || alone) return old?.remove();
  if (old) return;
  const close = () => { act("news"); box.remove(); }, more = el("a", "link", t("What's new"));
  more.href = `${board.about.repo}/blob/main/CHANGELOG.md`;
  more.target = "_blank";
  more.rel = "noopener";
  const box = el("aside", "news", el("b", "", t("Faro has been updated to {0}", board.about.version)), !rules && el("p", "", t("New, and off until you want it: your agents can list what they leave for you to decide. It adds a block to your CLAUDE.md, which you can read first in Settings.")),
    el("div", "actions", button(t("See Settings"), "main", () => { close(); go("settings", null); }), more, button(t("Close"), "", close)));
  document.body.append(box);
}

// Talking to the central

async function act(type, more = {}) {
  try {
    const r = await fetch("/api/act", { method: "POST", headers: { "content-type": "application/json", "x-faro-key": key }, body: JSON.stringify({ type, ...more }) });
    if (!r.ok) throw new Error((await r.json().catch(() => null))?.error ?? t("That did not work"));
    return true;
  } catch (e) {
    toast(e instanceof TypeError ? t("Faro is not answering. Is it still running?") : e.message);
    return false;
  }
}
let toastTimer;
function toast(text) {
  $("toast").textContent = text;
  $("toast").hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { $("toast").hidden = true; }, 5000);
}
const canNotify = () => "Notification" in window && Notification.permission === "granted";

let connection = null;
async function listen() {
  connection?.abort();
  const mine = connection = new AbortController();
  let quiet;
  const alive = () => { clearTimeout(quiet); quiet = setTimeout(() => mine.abort(), 40_000); };
  try {
    alive();
    const r = await fetch(`/api/stream?avisos=${canNotify() ? 1 : 0}`, { headers: { "x-faro-key": key ?? "" }, signal: mine.signal });
    if (r.status === 401) return locked();
    if (!r.ok) throw new Error();
    document.body.classList.remove("stale");
    $("down").hidden = true;
    const reader = r.body.pipeThrough(new TextDecoderStream()).getReader();
    for (let buffer = ""; ;) {
      const { done, value } = await reader.read();
      if (done) break;
      alive();
      buffer += value;
      for (let end; (end = buffer.indexOf("\n")) >= 0; buffer = buffer.slice(end + 1)) if (end) receive(JSON.parse(buffer.slice(0, end)));
    }
  } catch (e) { if (!mine.signal.aborted) console.error(e); }
  clearTimeout(quiet);
  if (mine !== connection) return;
  document.body.classList.add("stale");
  $("down").textContent = t("Faro has stopped. Type “faro” in your terminal.");
  $("down").hidden = false;
  setTimeout(listen, 2000);
}
function locked() {
  $("main").replaceChildren(el("p", "empty", t("This browser does not have the key. Type “faro” in your terminal and it will open with it.")));
}
function receive(message) {
  if (message.type === "alert") {
    // With the same tag, several Faro windows show a single notification.
    const n = new Notification(message.title, { body: message.text, tag: message.id, icon: "/icon.png" });
    n.onclick = () => { window.focus(); if (!alone) focusOn(message.id); n.close(); };
    return;
  }
  now = message.now;
  const first = !board, events = changes(board, message.board);
  board = message.board;
  sound.use(board.settings.sounds, async name => { const r = await fetch(`/api/sound/${name}`, { headers: { "x-faro-key": key } }); if (!r.ok) throw new Error(); return r.arrayBuffer(); });
  if (first) { restore(message.prefs, sendPrefs); resume(); } else flush();
  if (first && !board.settings.ready && !alone) view = "settings";
  const { lang } = board.settings;
  // The first time, the browser knows better than the server which language you use.
  if (first && !lang) act("language", { lang: getLang() });
  else if (lang && lang !== getLang()) { setLang(lang); translatePage(); fold(recall("folded", false)); mounted = ""; }
  draw();
  news();
  happen(events);
  if (first && view === "status" && selected) map.show(agent ? `${selected}/${agent}` : selected);
}

/** Each chat has its own pitch, so that you end up telling them apart by ear. */
/** Moves the map and makes it sound. It all arrives at once, every two seconds: here it is spread out, as it happened. */
function happen(events) {
  const inMap = view === "status" && map;
  // Outside Status you only hear what is for you. Separate windows are silent: the main one already tells you.
  const heard = new Set(alone ? [] : audible(events).filter(e => inMap || e.kind === "need" || e.kind === "done"));
  // What you hear goes one by one, each thing with its movement. What you don't, moves in between.
  let turn = 0;
  for (const e of events.slice(0, 40)) setTimeout(() => {
    const tell = (name, id) => { if (heard.has(e)) sound.tell(name, { pan: inMap ? map.panOf(id) : 0, tune: pitchOf(cards(), id) }); };
    if (e.kind !== "message") { if (inMap) map.react(e); return tell(e.kind, e.id); }
    tell("send", e.id);
    if (inMap) map.deliver(e.id, e.to, () => tell("arrive", e.to));
  }, heard.has(e) || !small(e) ? Math.min(turn++ * 190, 1800) : Math.random() * 1800);
}

// Parts

const cards = () => board.projects.flatMap(p => p.cards);
const find = id => cards().find(c => c.id === id);
const projectOf = id => board.projects.find(p => p.cards.some(c => c.id === id))?.name ?? "";
const effort = { low: "low", medium: "medium", high: "high", xhigh: "xhigh", max: "max" };
function button(text, cls, action, disabled = false) {
  const b = el("button", `btn ${cls}`, text);
  b.type = "button";
  b.onclick = action;
  b.disabled = disabled;
  return b;
}
function tool(name, label, action) {
  const b = el("button", "tool", icon(name));
  b.title = label;
  b.setAttribute("aria-label", label);
  b.onclick = action;
  return b;
}
const edits = (files, owner) => el("ul", "log", files.map(([name, at]) => fresh(at, el("li", "", el("time", "", time(at)), openable(name, owner)))));
/** A file you can open. The central looks up where it is: this page only knows its name. */
function openable(name, owner) {
  const b = el("button", "open", name);
  b.title = t("Open {0}", name);
  b.dataset.key = `${owner} ${name}`;
  b.onclick = () => act("file", { owner, name });
  return b;
}
/** What has just changed lights up for a few seconds. */
const fresh = (at, li) => { if (now - at < 12_000) { li.className = "fresh"; li.dataset.at = at; li.style.setProperty("--clock", `${at - now}ms`); } return li; };
/** Those of one conversation: the latest, and the rest if you ask. */
function filesOf(s) {
  const all = unfolded.has(s.id), rest = s.files.length - 5, name = el("h3", "cut", s.title), more = el("button", "more", all ? t("Show less") : t("Show {0} more", rest));
  name.title = s.title;
  more.dataset.key = `mas ${s.id}`;
  more.onclick = () => { if (all) unfolded.delete(s.id); else unfolded.add(s.id); remember("unfolded", [...unfolded].filter(find)); draw(); };
  const box = el("section", "files", name, edits(all ? s.files : s.files.slice(0, 5), s.id), rest > 0 && more);
  box.dataset.chat = s.id;
  return box;
}
/** The files, in view. The step-by-step, only if you ask. */
const work = (s, owner = s.id) => [s.files.length > 0 && [el("h3", "", t("Edited files")), edits(s.files.slice(0, 20), owner)], s.log.length > 0 && el("details", "trail", el("summary", "", t("Show every step")), log([...s.log].reverse()))];
function log(lines) {
  return el("ul", "log", lines.map(([at, text, kind]) => el("li", "", el("time", "", time(at)), el("span", kind ?? "", text))));
}

// Drawing. Each view has fixed slots and only the one that changes is rebuilt, so what you are using is left alone.

let mounted = "", slots = {};
function slot(name, tag = "div", cls = "") { return slots[name] = el(tag, cls); }
function fill(name, signature, build) {
  const box = slots[name], text = JSON.stringify(signature);
  if (!box || box.signature === text) return;
  box.signature = text;
  keep(box, () => box.replaceChildren(...[build()].flat(Infinity).filter(Boolean)));
  const body = box.closest(".module > div");
  if (body) squeeze(body);
}
const redraw = name => { if (slots[name]) slots[name].signature = null; draw(); };

/** Changes a piece without losing the scroll, the focus or what you are typing. */
function keep(box, change) {
  const active = box.contains(document.activeElement) ? document.activeElement : null, name = active?.dataset.key, at = active?.selectionStart, x = box.scrollLeft, y = box.scrollTop;
  const open = [...box.querySelectorAll("details")].map(d => d.open);
  change();
  box.querySelectorAll("details").forEach((d, i) => { d.open = open[i] ?? false; });
  box.scrollTo(x, y);
  const again = name && [...box.querySelectorAll("[data-key]")].find(n => n.dataset.key === name);
  if (!again) return;
  again.focus({ preventScroll: true });
  if (at != null && ["text", "textarea"].includes(again.type)) again.setSelectionRange(at, at);
}

function draw() {
  // In the middle of an accent, rebuilding the field would swallow it.
  if (!board || composing) return;
  const c = count(cards()), minute = Math.floor(now / 60_000);
  document.title = `${c.waiting ? `(${c.waiting}) ` : ""}${alone ? find(alone)?.title ?? "Faro" : "Faro"}`;
  $("favicon").href = c.waiting ? "/icon-need.svg" : "/icon.svg";
  if (!alone) navigator.setAppBadge?.(c.waiting).catch(() => {});
  $("mark").firstElementChild.src = c.waiting ? "/icon-need.svg" : "/icon.svg";
  if ($("need").textContent !== c.text) $("need").textContent = c.text;
  badge.textContent = c.waiting || "";
  wheel();
  for (const b of document.querySelectorAll("[data-view]")) if (b.dataset.view === (view === "answer" ? "panel" : view)) b.setAttribute("aria-current", "page"); else b.removeAttribute("aria-current");
  document.body.classList.toggle("alone", !!alone);
  const { mount, update } = views[view], id = view === "panel" ? `panel ${[...hidden].sort()}` : view;
  if (mounted !== id) {
    mounted = id;
    slots = {};
    $("main").replaceChildren(mount());
    $("main").scrollTo(0, 0);
  }
  update(minute);
  todo.update(board.todo);
  drawPip();
}
/** When a session opens or closes, its card grows or shrinks into place. */
function go(next, id = selected, sub = null) {
  const change = () => {
    view = next;
    selected = id;
    agent = sub;
    draw();
    if (!main || view === "about" || view === "answer") return;
    remember("view", view);
    remember("chat", view === "status" && selected ? [selected, agent].filter(Boolean) : null);
  };
  const name = on => { const n = document.querySelector(`[data-pane="${CSS.escape(id ?? "")}"]`); if (n) n.style.viewTransitionName = on ? "pane" : ""; };
  if (!document.startViewTransition || !id || view === next || !(next === "status" || view === "status") || matchMedia("(prefers-reduced-motion: reduce)").matches) return change();
  name(true);
  document.startViewTransition(() => { name(false); change(); name(true); }).finished.finally(() => name(false));
}
const focusOn = (id, sub) => { go("status", id, sub); map?.show(sub ? `${id}/${sub}` : id); };

// Panel

/** What is kept is what you have changed: a section you have hidden, or an extra you have turned on, with a “+” in front. */
const shown = name => EXTRAS.has(name) ? hidden.has(`+${name}`) : !hidden.has(name);
function show(name, on) {
  const extra = EXTRAS.has(name);
  if (on === extra) hidden.add(extra ? `+${name}` : name); else hidden.delete(extra ? `+${name}` : name);
  remember("hidden", [...hidden]);
  draw();
}
const closer = name => closes(tool("close", t("Hide “{0}”", t(PARTS[name])), () => { show(name, false); toast(t("Hidden. To bring it back, right-click the Panel icon.")); }));
const closes = b => { b.classList.add("closes"); return b; };
function part(name, tools, cls = "") {
  if (!shown(name)) return null;
  const box = el("section", `module ${cls}`, el("h2", "", t(PARTS[name]), slot(`${name}Note`, "span"), tools, closer(name)), slot(name, "div", name === "wall" ? "wall" : ""));
  box.dataset.part = name;
  return box;
}
const many = (n, one, more) => n > 0 && `${n} ${t(n === 1 ? one : more)}`;
/** The button that takes you to the chat, icon only. */
function jump(s) {
  const b = tool("chat", t("Go to chat: {0}", s.title), () => open(s));
  b.classList.add("talk");
  b.dataset.key = `ir ${s.id}`;
  return b;
}
function pane(s) {
  const helpers = s.agents.filter(a => a.state === "running");
  const b = el("article", "pane", el("div", "head", live(s), el("b", "", s.title), el("span", "soft", s.state === "done" ? t("finished") : age(now, s.since, "now")), s.local && jump(s)),
    // If what is pending is already shown in full on the left, colour is enough here.
    s.state === "need" ? view === "panel" && !hidden.has("needs") ? el("div", "waits", wants(s)) : el("div", "ask", el("b", "", wants(s))) : el("div", "now", el("p", "", s.now), bar(s), relay(s)),
    s.state === "work" && pulse(s.beats),
    helpers.length > 0 && el("ul", "helpers", helpers.slice(0, 4).map(a => el("li", "", live(a), el("span", "cut", a.name))), helpers.length > 4 && el("li", "soft", t("and {0} more", helpers.length - 4))),
    el("div", "foot", [find(s.boss) && `↳ ${find(s.boss).title}`, projectOf(s.id), s.model, s.context > 0 && t("{0} context", amount(s.context)), many(s.errors, "error", "errors"), s.decisions.length > 0 && t("{0} to decide", s.decisions.length)].filter(Boolean).map(t => el("span", "", t))));
  b.dataset.key = b.dataset.pane = b.dataset.chat = s.id;
  return b;
}
const paneSign = s => [s.id, s.title, s.local, s.state, s.doing, s.need?.text, s.now, s.holder, s.steps, s.beats, s.model, s.context, s.edited, s.errors, s.decisions.length, find(s.boss)?.title, s.agents.filter(a => a.state === "running").map(a => [a.name, a.doing]), projectOf(s.id)];
/** What is running, what is waiting for you and what finished recently. The rest, in the search. */
const active = () => together(cards().filter(s => s.state !== "idle" || s.recent));
function fillWall(minute, list) {
  fill("wall", [minute, list.map(paneSign)], () => list.length ? list.map(pane) : el("p", "empty", cards().length ? t("Nothing running right now.") : t("No recent sessions. When you start one in Claude, it will show up here.")));
}

const views = {
  panel: {
    mount() {
      const columns = [
        ["minmax(280px, 9.2fr)", "needs", part("needs", null, "wide"), part("decide", null, "some"), part("done", null, "fit"), part("plan", null, "fit"), part("usage", tool("stats", t("See the stats"), () => go("stats", null)))],
        ["minmax(0, 24fr)", "wall", part("wall", [tool("modules", t("Choose what to show"), e => { const at = e.currentTarget.getBoundingClientRect(); choose(at.left, at.bottom + 5); }), tool("grow", t("Open Status"), () => go("status", null))])],
        ["minmax(250px, 8.4fr)", "files", part("todo", [tool("detach", t("Open it in its own window"), floatTodo), tool("grow", t("See every list"), () => go("todo", null))], "some"), part("files")]
      ].map(([width, name, ...parts]) => [width, name, parts.filter(Boolean)]).filter(([, , parts]) => parts.length);
      const panel = el("div", "panel", columns.map(([, name, parts]) => { const box = el("div", "stack", parts); box.dataset.column = name; return box; }));
      refit = resizable(panel, columns.map(([width]) => width), () => sound.play("plug"));
      refit();
      if (slots.todo) slots.todo.append(todo.mini().root);
      if (!columns.length) panel.append(el("div", "empty", el("p", "", t("You have hidden every section of the Panel.")), button(t("Choose what to show"), "main", e => { const at = e.currentTarget.getBoundingClientRect(); choose(at.left, at.bottom + 5); })));
      return panel;
    },
    update(minute) {
      const all = cards(), needs = all.filter(s => s.state === "need").sort((a, b) => a.since - b.since), done = all.filter(s => s.state === "done"), sums = board.totals;
      fillWall(minute, active());
      const working = all.filter(s => s.state === "work").length, agents = all.flatMap(s => s.agents).filter(a => a.state === "running").length;
      fill("wallNote", [all.length, working, agents], () => [count(all).total, working > 0 && t("{0} working", working), many(agents, "subagent", "subagents")].filter(Boolean).join(", "));
      fill("needsNote", needs.length, () => String(needs.length));
      fill("needs", [minute, needs.map(s => [s.id, s.stamp, s.title, s.request, answered.has(s.request?.id)])], () => el("div", "needs",
        !needs.length && el("p", "quiet", t("Nothing pending.")),
        needs.map(s => {
          const who = el("button", "who", live(s), el("b", "cut", s.title), el("span", "soft", ago(now, s.since)));
          who.dataset.chat = s.id;
          who.onclick = () => focusOn(s.id);
          return el("div", "", who, el("div", "ask", ask(s)));
        })));
      // With none they take no room, unless they are alone in their column.
      for (const [name, some] of [["decide", board.decisions.length], ["done", done.length]]) if (slots[name]) { const box = slots[name].parentNode; box.hidden = !some && box.parentNode.querySelectorAll(":scope > .module").length > 1; }
      refit();
      fill("decideNote", board.decisions.map(c => c.list.length), () => String(board.decisions.reduce((n, c) => n + c.list.length, 0)));
      fill("decide", board.decisions, () => board.decisions.length ? undecided(board.decisions) : el("p", "none quiet", t("Nothing pending.")));
      fill("done", [minute, done.map(s => [s.id, s.title])], () => el("div", "needs", !done.length && el("p", "quiet", t("None.")), done.map(s => { const b = el("button", "finished", live(s), el("b", "cut", s.title), el("span", "soft", ago(now, s.since))); b.dataset.chat = s.id; b.onclick = () => focusOn(s.id); return b; })));
      fill("planNote", board.plan.state, () => board.plan.state === "ok" ? t("used so far") : "");
      fill("plan", [minute, board.plan], () => plan(board.plan));
      fill("usageNote", sums.tokens, () => t("{0} tokens in 24 h", amount(sums.tokens)));
      fill("usage", [sums.hours, sums.first, sums.projects], usage);
      const left = board.todo.flatMap(c => c.lists).flatMap(l => l.items).filter(i => !i.done).length;
      fill("todoNote", left, () => left ? String(left) : "");
      const files = all.filter(s => s.files.length).sort((a, b) => b.files[0][1] - a.files[0][1]);
      fill("filesNote", 0, () => t("last 24 h"));
      fill("files", [files.map(s => [s.id, s.title, s.files]), [...unfolded]], () => files.length ? files.map(filesOf) : el("p", "none quiet", t("None yet.")));
    }
  },
  status: {
    mount() {
      map = statusMap({ select: focusOn, chat: open, amount, keep, dropped: () => sound.play("plug"), changed: on => { slots.tidy.hidden = !on; } });
      const tidy = slot("tidy", "span"), full = document.documentElement;
      tidy.append(tool("tidy", t("Tidy up"), () => map.tidy()));
      tidy.hidden = true;
      return el("div", "stage", map.root, el("div", "corner", tidy, ear(), tool("grow", t("Full screen"), () => document.fullscreenElement ? document.exitFullscreen() : full.requestFullscreen())), slot("drawer", "aside", "drawer big"));
    },
    update(minute) {
      const s = find(selected), a = s?.agents.find(x => x.id === agent), box = slots.drawer;
      if (!s) selected = null;
      if (!a) agent = null;
      map.update(active(), { projectOf, now, minute, selected, agent, idle: cards().length > 0 });
      box.hidden = !s;
      if (!s) return;
      if (!box.childNodes.length) box.append(slot("bigHead", "div", "head"), el("div", "bodies", slot("main", "div", "main"), slot("bigLog"), slot("side", "div", "right")));
      // It opens on the opposite side: the box you clicked and its cables stay in view.
      box.classList.toggle("left", map.sideOf(s.id) > 0 && box.parentNode.clientWidth >= 1240);
      box.dataset.pane = s.id;
      if (a) helper(a, s, minute); else session(s, minute, true);
    }
  },
  session: {
    mount: () => el("div", "full only", el("section", "big", slot("bigHead", "div", "head"), el("div", "bodies", el("div", "left", slot("main", "div", "main"), slot("bigLog")), slot("side", "div", "right")))),
    update: minute => session(find(alone), minute, false)
  },
  answer: { mount: () => reply.mount(), update: () => reply.update(board.decisions.find(c => c.id === selected) ?? null, keep) },
  stats: { mount: () => stats.mount(), update: () => stats.update() },
  todo: { mount: () => todo.page, update() {} },
  about: { mount: () => slot("page"), update: () => fill("page", board.about, about) },
  settings: { mount: () => slot("page"), update: () => fill("page", [board.settings, "Notification" in window && Notification.permission], settings) }
};

// To do

const todo = lists({ act, dropped: () => sound.play("plug"), options });
const pad = $("jot");
/** The small one, on top of whatever page you are on. */
function jot() {
  if (!board || pad.open) return;
  window.focus();
  const small = todo.mini();
  pad.replaceChildren(small.root);
  pad.showModal();
  todo.update(board.todo);
  small.field.focus();
}
pad.onclick = e => { if (e.target === pad) pad.close(); };
pad.onclose = () => pad.replaceChildren();
/** The lists on their own. In Chrome and Edge they stay on top of Claude, so you can write without leaving it. */
async function floatTodo() {
  const normal = () => popup("view=todo", 420, 560);
  if (!("documentPictureInPicture" in window)) return normal();
  let win;
  try { win = await documentPictureInPicture.requestWindow({ width: 340, height: 420 }); } catch { return normal(); }
  const { document: page } = win, small = todo.mini();
  dress(page);
  page.title = t("To do");
  page.body.className = "jots";
  page.body.append(small.root);
  todo.update(board.todo);
  small.field.focus();
}

/** The wheel in the sidebar. Shows the 5 hours, or whichever is about to run out. */
function wheel() {
  const { state, limits } = board.plan, main = tightest(limits), b = $("plan"), text = JSON.stringify([state, main, getLang()]);
  if (b.signature === text) return;
  b.signature = text;
  drawWheel(b, main);
}
let planOpen = false;
$("plan").onpointerdown = () => { planOpen = !!document.querySelector(".plan-info"); };
$("plan").onclick = e => {
  // If it was already open, the click itself has closed it.
  if (!board || planOpen) { planOpen = false; return; }
  const at = e.currentTarget.getBoundingClientRect(), box = el("div", "plan-info", el("b", "", t("Plan limits")), plan(board.plan));
  float(box, at.right + 6, at.bottom);
};
function plan({ state, limits, at }) {
  if (state !== "ok") {
    const help = { loading: t("Asking Claude…"), missing: t("This needs the “claude” command on this computer."), none: t("Claude is not saying right now. Faro will ask again by itself."),
      login: t("One step left, just once: type this in your terminal and sign in with your account.") }[state];
    const command = "claude auth login", copy = button(t("Copy"), "", async () => { toast(await clip(command) ? t("Copied. Paste it in your terminal.") : t("The browser would not allow copying")); });
    return el("div", "limits", el("p", "quiet", help), state === "login" && el("div", "command", el("code", "", command), copy));
  }
  return el("div", "limits", limitRows(limits, now), now - at > 900_000 && el("p", "soft", t("As of {0} ago", ago(now, at))));
}
function usage() {
  const { hours: list, first, projects } = board.totals, top = Math.max(...list, 1);
  return el("div", "usage", el("div", "chart", list.map((n, i) => {
    const b = el("i");
    b.style.height = `${n ? Math.max(2, n / top * 100) : 0}%`;
    b.title = t("{0}: {1} tokens", time(first + i * 3600_000), amount(n));
    return b;
  })), el("div", "axis", [0, 6, 12, 18].map(i => el("span", "", time(first + i * 3600_000))), el("span", "", t("Now"))),
  el("dl", "facts", projects.slice(0, 5).flatMap(([name, n]) => [el("dt", "cut", name), el("dd", "", amount(n))])));
}

/** Where you were before answering, to go back there. */
let from = ["panel", null];
const reply = answering({ toast, now: () => now, back: () => go(...from), visit: chat => act("open", { id: chat.id }),
  async copied(chat, texts) { await act("replied", { id: chat.id, texts }); if (chat.local) act("open", { id: chat.id }); } });
function respond(id, text) {
  if (view !== "answer") from = [view, view === "status" ? selected : null];
  go("answer", id);
  if (text) reply.show(text);
}
/** What is left to decide, by chat. What holds something up goes first. */
function undecided(chats) {
  const urgent = c => c.list.some(d => d.blocks);
  return [...chats].sort((a, b) => urgent(b) - urgent(a)).map(chat => {
    const from = el("button", "from cut", chat.title), there = chat.local && tool("chat", t("Go to chat: {0}", chat.title), () => act("open", { id: chat.id })), answer = el("button", "all", t("Answer"));
    from.dataset.key = `de ${chat.id}`;
    // Old ones are not on the map: they open in Claude.
    from.onclick = () => find(chat.id) ? focusOn(chat.id) : act("open", { id: chat.id });
    from.disabled = !chat.local && !find(chat.id);
    if (there) { there.classList.add("talk"); there.dataset.key = `ve ${chat.id}`; }
    answer.dataset.key = `contesta ${chat.id}`;
    answer.title = t("Answer from here, and take it to the chat");
    answer.onclick = () => respond(chat.id);
    const box = el("section", "decide", el("h3", "", from, el("span", "cut where", chat.project), answer, there), [...chat.list].sort((a, b) => !!b.blocks - !!a.blocks).map(d => decision(d, chat)));
    box.dataset.chat = chat.id;
    return box;
  });
}
function decision({ text, note, blocks, at, copied }, chat) {
  const settle = tool("done", t("Already decided"), () => act("settle", { id: chat.id, text })), question = el("button", "question", text);
  settle.dataset.key = `ya ${chat.id} ${text}`;
  question.dataset.key = `duda ${chat.id} ${text}`;
  question.onclick = () => respond(chat.id, text);
  const box = el("div", "decision", el("div", "", question, note && el("p", "", note), blocks && el("p", "blocks", t("Holds up: {0}", blocks)), copied && el("p", "copied", t("Copied, but not sent yet."))), settle);
  box.title = [note, blocks && t("Holds up: {0}", blocks), at && ago(now, at)].filter(Boolean).join("\n");
  return box;
}

/** Stats does its own drawing: it only asks the central for the figures. */
const stats = statsPage({ async load() { const r = await fetch("/api/stats", { headers: { "x-faro-key": key } }); if (!r.ok) throw new Error(r.status); return r.json(); }, async machine() { const r = await fetch("/api/machine", { headers: { "x-faro-key": key } }); if (!r.ok) throw new Error(r.status); return r.json(); }, open: id => go("status", id) });

let refit = () => {};
/** Which sections the Panel shows. It stays open while you choose, and Faro remembers. */
function choose(x, y, from) {
  const box = el("div", "menu"), build = key => {
    const row = (name, text, role, action, on) => {
      const b = el("button", "", el("span", "tick", on && icon("done")), text);
      b.setAttribute("role", role);
      if (role === "menuitemcheckbox") b.setAttribute("aria-checked", on);
      b.dataset.key = name;
      b.onclick = () => { action(); build(name); };
      return b;
    };
    const rows = Object.entries(PARTS).map(([name, title]) => row(name, t(title), "menuitemcheckbox", () => show(name, !shown(name)), shown(name)));
    box.replaceChildren(...[from && row("from", t("Hide “{0}”", t(PARTS[from])), "menuitem", () => { show(from, false); box.hidePopover(); }), el("b", "", t("Show in the Panel")), ...rows,
      Object.keys(PARTS).some(name => !shown(name)) && row("all", t("Show all"), "menuitem", () => { hidden = new Set([...EXTRAS].map(name => `+${name}`)); remember("hidden", [...hidden]); draw(); })].filter(Boolean));
    if (key) (box.querySelector(`[data-key="${key}"]`) ?? box.querySelector("button")).focus({ focusVisible: false });
  };
  build();
  asMenu(box, t("Show in the Panel"), x, y);
}
/** `up`: it opens upwards from there. */
function float(box, x, y, up) {
  box.classList.add("float");
  box.popover = "auto";
  document.body.append(box);
  box.showPopover();
  box.style.left = `${Math.max(6, Math.min(x, innerWidth - box.offsetWidth - 6))}px`;
  box.style.top = `${Math.max(6, Math.min(up ? y - box.offsetHeight : y, innerHeight - box.offsetHeight - 6))}px`;
  box.addEventListener("toggle", t => { if (t.newState === "closed") box.remove(); });
}

/** The right-click menu, the same in the Panel and in Status. */
function menu(s, x, y) {
  const boss = leader(s), mark = { id: s.id, stamp: s.stamp };
  options(s.title, [s.local && [t("Go to chat"), "chat", () => open(s)],
    ["need", "done", "hold"].includes(s.state) && [t("Mark as seen"), "done", () => act("seen", mark)],
    (s.state === "done" || s.recent) && [t("Remove from here"), "close", () => { act("remove", mark); toast(t("Removed. If you want it back, look for it with ⌘K.")); }, "closes"],
    s.removed && [t("Show again"), "back", () => act("restore", mark)],
    boss && [boss.solo ? t("Let its chats ask me too") : t("I only talk to “{0}”", boss.title), boss.solo ? "status" : "chat", () => through(boss, !boss.solo)],
    [t("Open in its own window"), "detach", () => detach(s)]], x, y);
}
/** A menu with these: what each one says, its icon and what it does. */
function options(label, rows, x, y, up) {
  const box = el("div", "menu", rows.filter(Boolean).map(([text, name, action, cls]) => {
    const b = el("button", cls, icon(name), text);
    b.setAttribute("role", "menuitem");
    b.onclick = () => { box.hidePopover(); action(); };
    return b;
  }));
  asMenu(box, label, x, y, up);
}
function asMenu(box, label, x, y, up) {
  box.setAttribute("role", "menu");
  box.setAttribute("aria-label", label);
  box.onkeydown = e => {
    const all = [...box.querySelectorAll("button")], at = all.indexOf(document.activeElement);
    if (!["ArrowDown", "ArrowUp"].includes(e.key)) return;
    e.preventDefault();
    all[(at + (e.key === "ArrowDown" ? 1 : all.length - 1)) % all.length].focus();
  };
  sound.play("open");
  float(box, x, y, up);
  box.querySelector("button").focus({ focusVisible: false });
}
addEventListener("contextmenu", e => {
  const on = e.target.closest?.("[data-chat], [data-part], [data-view=panel]"), s = on && board && find(on.dataset.chat);
  // Other pages have sections too, and those are not for the Panel to hide.
  if (!on || !board || (on.dataset.chat && !s) || (on.dataset.part && !PARTS[on.dataset.part]) || e.target.closest("input, textarea, pre")) return;
  e.preventDefault();
  // With the keyboard there is no mouse to point: it shows next to the box.
  const at = on.getBoundingClientRect(), mouse = e.clientX || e.clientY;
  const x = mouse ? e.clientX : at.left + 12, y = mouse ? e.clientY : at.top + 32;
  if (s) return menu(s, x, y);
  if (view !== "panel") go("panel", null);
  if (on.dataset.view) choose(at.right + 6, at.top); else choose(x, y, on.dataset.part);
});

/** The chat in charge that this one belongs to, itself included. */
const leader = s => cards().some(c => c.boss === s.id) ? s : find(s.boss);
const through = (boss, on) => { act("solo", { id: boss.id, on }); toast(on ? t("From now on, what its chats ask goes to “{0}”.", boss.title) : t("Its chats can ask you again.")); };

// One session, in detail

function session(s, minute, inMap) {
  if (!s) {
    for (const name of ["bigHead", "bigLog", "side"]) fill(name, "nada", () => []);
    return fill("main", "nada", () => el("p", "empty", t("This session is no longer among the recent ones.")));
  }
  const project = projectOf(s.id);
  fill("bigHead", [s.id, s.title, s.state, s.doing, project], () => [
    live(s), el("p", "cut", el("b", "", s.title), " ", el("span", "soft", project)),
    tool("detach", t("Open this session in its own window"), () => detach(s)),
    inMap && closes(tool("close", t("Close"), () => go("status", null)))]);
  fill("main", [minute, s.id, s.stamp, s.state, s.now, s.steps, s.request, s.decisions, answered.has(s.request?.id)], () => [
    s.state === "need" ? el("div", "ask", ask(s)) : [el("h2", "", s.now), bar(s), status(s, now)],
    el("div", "actions", s.state !== "need" && (s.local ? talk(s, "main") : el("p", "hint", t("It is in your terminal."))), dismiss(s)),
    s.decisions.length > 0 && el("section", "decide", el("h3", "", t("To decide"), button(t("Answer"), "", () => respond(s.id))), s.decisions.map(d => decision(d, s)))]);
  fill("bigLog", [s.id, s.log, s.files], () => work(s));
  const crew = cards().filter(c => c.boss === s.id);
  fill("side", [minute, s.id, s.boss, s.solo, crew.map(c => [c.id, c.title, c.state]), s.steps, s.agents, s.asked, s.spans, s.model, s.effort, s.context, s.turns, s.edited, s.errors, project, board.names], () => {
    const facts = [[t("Model"), s.model && `${s.model}${effort[s.effort] ? `, ${t(effort[s.effort])}` : ""}`], [t("Context"), s.context && amount(s.context)], [t("Turns"), s.turns], [t("Edited files"), s.edited], [t("Errors"), s.errors]];
    const boss = find(s.boss), up = boss && el("button", "link", boss.title);
    if (up) up.onclick = () => focusOn(boss.id);
    return [up && [el("h3", "", t("Launched by")), up], s.steps.length > 0 && [el("h3", "", t("Steps")), steps(s)],
      crew.length > 0 && [el("h3", "", t("Chats it started")), el("div", "agents", crew.map(c => { const b = el("button", "", el("span", "", c.title), el("span", "", { work: t("Working"), need: t("Needs you"), hold: t("Waiting for this chat") }[c.state] ?? t("Finished"))); b.onclick = () => focusOn(c.id); return b; })), only(s)],
      s.agents.length > 0 && [el("h3", "", t("Subagents")), el("div", "agents", s.agents.map(a => { const b = el("button", "", el("span", "", a.name), el("span", "", { running: ago(now, a.started), finished: t("Finished"), quiet: t("Quiet") }[a.state])); b.onclick = () => focusOn(s.id, a.id); return b; }))],
      el("h3", "", t("Details")), el("dl", "facts", facts.filter(f => f[1]).flatMap(([name, value]) => [el("dt", "", name), el("dd", "", String(value))])),
      s.spans.length > 0 && [el("h3", "", t("Last 3 hours")), lane(s, now, 3)],
      s.asked && [el("h3", "", t("You asked")), el("p", "asked", s.asked)],
      el("h3", "", t("Project")), projectPicker(s, project)];
  });
}
/** For when you have asked a chat to be the only one you deal with. */
function only(s) {
  const input = toggle(t("I only talk to this chat"), s.solo);
  input.onchange = () => through(s, input.checked);
  return el("label", "only", el("span", "", el("b", "", t("I only talk to this chat")), el("span", "", t("What its chats ask or finish goes to it and does not claim you. Permissions still do: only you can give those."))), input);
}
/** A subagent: you cannot answer it, only look. */
function helper(a, s, minute) {
  const boss = s.agents.find(x => x.id === a.parent), key = [minute, a.id, a.state, a.now];
  fill("bigHead", [a.id, a.name, a.state, a.doing, s.title], () => [live(a), el("p", "cut", el("b", "", a.name)), closes(tool("close", t("Close"), () => go("status", null)))]);
  fill("main", key, () => [el("h2", "", a.now), el("p", "text", { running: age(now, a.started, "Just launched", "running for {0}"), finished: t("Finished, {0}", ago(now, a.last)), quiet: t("No movement for {0}", ago(now, a.last)) }[a.state]),
    el("div", "actions", s.local && talk(s, "main"))]);
  fill("bigLog", [a.id, a.log, a.files], () => work(a, `agent-${a.id}`));
  fill("side", [a.id, a.model, a.context, a.acts, a.errors, a.asked, boss?.name, s.title], () => {
    const up = el("button", "link", boss ? boss.name : s.title);
    up.onclick = () => focusOn(s.id, boss?.id);
    return [el("h3", "", t("Launched by")), up, el("h3", "", t("Details")), el("dl", "facts", [[t("Model"), a.model], [t("Context"), a.context && amount(a.context)], [t("Actions"), a.acts], [t("Errors"), a.errors]].filter(f => f[1]).flatMap(([name, value]) => [el("dt", "", name), el("dd", "", String(value))])),
      a.asked && [el("h3", "", t("Its task")), el("p", "asked", a.asked)]];
  });
}
function projectPicker(s, project) {
  const pick = el("select", "", board.names.map(n => new Option(n, n)), new Option(t("New project…"), ""));
  pick.value = project;
  pick.setAttribute("aria-label", t("Project"));
  pick.dataset.key = "proyecto";
  pick.onchange = async () => {
    const name = pick.value || await question({ title: t("What is the project called?"), yes: t("Create"), value: "" });
    if (!name || !await act("move", { id: s.id, name })) redraw("side");
  };
  const rename = button(t("Rename"), "", async () => {
    const name = await question({ title: t("New name for “{0}”", project), yes: t("Rename"), value: project });
    if (name && name !== project) act("rename", { old: project, name });
  });
  return el("div", "actions", pick, project !== "General" && rename);
}
function dismiss(s) {
  if (["need", "done", "hold"].includes(s.state)) return button(t("Seen"), "", () => act("seen", { id: s.id, stamp: s.stamp }));
  if (s.recent) return button(t("Remove from here"), "", () => act("remove", { id: s.id, stamp: s.stamp }));
  if (s.removed) return button(t("Show again"), "", () => act("restore", { id: s.id, stamp: s.stamp }));
  return null;
}
function talk(s, cls = "") {
  const b = button(t("Go to chat"), `talk ${cls}`, () => open(s));
  b.prepend(icon("chat"));
  return b;
}
async function open(s) { if (await act("open", { id: s.id }) && s.state === "done") act("seen", { id: s.id, stamp: s.stamp }); }

// Answering

function ask(s) {
  const there = s.local ? talk(s, s.request ? "" : "main") : el("p", "hint", t("Answer it in your terminal."));
  const boss = s.need.kind === "followUp" && find(s.boss), pass = boss && button(t("Leave it to “{0}”", boss.title), "pass", () => through(boss, true));
  if (pass) { pass.title = t("You will only talk to “{0}”, and it will bring you what its chats ask.", boss.title); pass.dataset.key = `pasa ${s.id}`; }
  return [el("b", "", wants(s)), s.request ? request(s, there) : el("div", "actions", there, pass)];
}
/** Keeps a click meant for something else from approving what has just appeared. */
const seenAt = new Map();
function settled(id, buttons) {
  if (!seenAt.has(id)) seenAt.set(id, Date.now());
  const wait = 700 - (Date.now() - seenAt.get(id));
  if (wait <= 0) return;
  for (const b of buttons) b.disabled = true;
  setTimeout(() => { for (const b of buttons) b.disabled = false; }, wait);
}
async function answer(id, body) {
  if (!await act("answer", { request: id, ...body })) return;
  answered.add(id);
  draw();
}
function request(s, there) {
  const { id, questions, detail } = s.request;
  if (answered.has(id)) return el("p", "hint", t("Answer sent."));
  if (!questions.length) {
    const yes = button(t("Allow once"), "main", () => answer(id, { action: "allow" })), no = button(t("Deny"), "", () => answer(id, { action: "deny" }));
    settled(id, [yes, no]);
    return el("div", "", el("pre", "", detail), el("div", "actions", yes, no, there));
  }
  const draft = drafts.get(id) ?? questions.map(() => []);
  drafts.set(id, draft);
  const send = el("button", "btn main", t("Answer"));
  const check = () => { send.disabled = !questions.every((_, i) => draft[i].length); };
  const form = el("form", "", questions.map((q, i) => {
    const choices = q.options.map((o, j) => {
      const input = el("input");
      input.type = q.multiple ? "checkbox" : "radio";
      input.name = `${id} ${i}`;
      input.checked = draft[i].includes(o.label);
      input.dataset.key = `${id} ${i} ${j}`;
      input.onchange = () => {
        draft[i] = q.options.map(x => x.label).filter(l => l === o.label ? input.checked : q.multiple && draft[i].includes(l));
        check();
      };
      return el("label", "option", input, el("span", "", el("b", "", o.label), o.detail && el("span", "", o.detail)));
    });
    return el("fieldset", "", questions.length > 1 && el("legend", "", q.text), choices);
  }), el("div", "actions", send, there));
  form.onsubmit = e => { e.preventDefault(); answer(id, { action: "reply", answers: Object.fromEntries(questions.map((q, i) => [q.text, draft[i]])) }); };
  check();
  return form;
}
// Search

const finder = $("finder"), search = finder.firstElementChild;
let found = [], at = 0;
function results() {
  const words = search.value.trim().toLowerCase(), match = s => s.title.toLowerCase().includes(words);
  found = !board ? [] : words ? [...cards().filter(match), ...board.parked.filter(match)].slice(0, 12) : cards().slice(0, 12);
  at = Math.min(at, Math.max(0, found.length - 1));
  $("found").replaceChildren(...(found.length ? found.map((s, i) => {
    const li = el("li", "", el("span", "cut", s.title), el("span", "soft", s.state ? projectOf(s.id) : t("Old session")));
    li.setAttribute("role", "option");
    li.setAttribute("aria-selected", i === at);
    li.onmousedown = e => { e.preventDefault(); pick(s); };
    return li;
  }) : [el("li", "soft", words ? t("No session has that name") : t("No recent sessions"))]));
}
function pick(s) {
  sound.play("open");
  finder.close();
  if (s.state) focusOn(s.id); else act("open", { id: s.id });
}
search.oninput = () => { at = 0; results(); };
function openFinder() {
  if (alone || finder.open) return;
  search.value = "";
  at = 0;
  results();
  finder.showModal();
}
$("find").onclick = openFinder;
finder.onclick = e => { if (e.target === finder) finder.close(); };
search.onkeydown = e => {
  if (e.key === "Enter" && found.length) pick(found[at]);
  if (!["ArrowDown", "ArrowUp"].includes(e.key) || !found.length) return;
  e.preventDefault();
  at = (at + (e.key === "ArrowDown" ? 1 : found.length - 1)) % found.length;
  results();
};

// Separate windows

function popup(search, width, height) {
  if (!window.open(`/?${search}`, `faro-${search}`, `popup,width=${width},height=${height}`)) toast(t("The browser blocked the window. Allow pop-ups for Faro."));
}
/** A window with nothing in it gets the looks of this one. */
function dress(page) { for (const name of ["base", "central"]) { const link = page.createElement("link"); link.rel = "stylesheet"; link.href = `${location.origin}/${name}.css`; page.head.append(link); } }
/** In Chrome and Edge it stays on top of everything; elsewhere it is a normal window. */
async function detach(s) {
  const normal = () => popup(`session=${encodeURIComponent(s.id)}`, 760, 560);
  if (!("documentPictureInPicture" in window) || pip) return normal();
  try { pip = { id: s.id, window: await documentPictureInPicture.requestWindow({ width: 380, height: 200 }) }; } catch { return normal(); }
  dress(pip.window.document);
  pip.window.addEventListener("pagehide", () => { pip = null; });
  drawPip();
}
function drawPip() {
  const s = pip && find(pip.id);
  if (!pip) return;
  const hot = s?.state === "need";
  pip.window.document.body.className = hot ? "hot" : "";
  pip.window.document.body.replaceChildren(!s ? el("p", "empty", t("This session is no longer among the recent ones."))
    : el("div", `small is-${s.state}`, el("b", "", s.title), el("h2", "", wants(s) ?? s.now), bar(s),
      el("div", "actions", hot ? button(t("See and answer"), "main", () => { window.focus(); focusOn(s.id); }) : talk(s), hot && dismiss(s), !hot && status(s, now))));
}

// Settings

function setting(title, text, control, extra) { return el("div", "setting", el("div", "", el("div", "", el("h3", "", title), el("p", "", text)), control), extra && el("div", "extra", extra)); }
function toggle(name, on, action) {
  const input = el("input", "switch");
  input.type = "checkbox";
  input.checked = on;
  input.dataset.key = name;
  input.setAttribute("role", "switch");
  input.setAttribute("aria-label", name);
  input.onchange = async () => { if (!await act(action, { on: input.checked })) input.checked = !input.checked; };
  return input;
}
/** What opens when you click the lighthouse: which version this is and where it lives. */
function about() {
  const { version, repo, license } = board.about, mark = el("img");
  mark.src = "/icon.svg";
  mark.alt = "";
  const link = (text, path = "") => { const a = el("a", "link", text); a.href = repo + path; a.target = "_blank"; a.rel = "noopener"; return a; };
  return el("div", "about", mark, el("h2", "", "Claude Faro"), el("p", "soft", t("Version {0}", version)),
    link(new URL(repo).pathname.slice(1)),
    el("p", "links", link(t("What's new"), "/blob/main/CHANGELOG.md"), link(t("Report a problem"), "/issues/new/choose"), link(t("{0} license", license), "/blob/main/LICENSE")));
}

/** The sidebar, whole or with icons only. Folded, the names show when you hover. */
function fold(on) {
  document.body.classList.toggle("folded", on);
  const b = $("fold"), name = on ? t("Unfold the sidebar") : t("Fold the sidebar");
  b.title = name;
  b.setAttribute("aria-label", name);
  b.setAttribute("aria-expanded", !on);
  for (const n of document.querySelectorAll("#side [data-view][data-icon]")) if (on) n.title = n.querySelector("[data-t]").textContent; else n.removeAttribute("title");
}
function languages() {
  return el("div", "choice", Object.entries(LANGS).map(([code, name]) => {
    const b = el("button", "", name);
    b.lang = code;
    b.setAttribute("aria-pressed", code === getLang());
    b.dataset.key = `lang ${code}`;
    b.onclick = () => act("language", { lang: code });
    return b;
  }));
}
/** Silences your sessions, or lets them be heard. */
function ear() {
  const b = tool("loud", "", () => { sound.listen(!sound.ear); paint(); if (sound.ear) sound.tell("arrive"); }), paint = () => {
    const name = sound.ear ? t("Silence your sessions") : t("Hear your sessions");
    b.replaceChildren(icon(sound.ear ? "loud" : "mute"));
    b.title = name;
    b.setAttribute("aria-label", name);
  };
  b.classList.add("mute");
  paint();
  return b;
}
const HEARD = { write: "Writing", run: "Running a command", look: "Reading or searching", launch: "Launches a subagent", agentDone: "A subagent finishes", start: "A chat starts", send: "Sends a message", arrive: "The message arrives", done: "A chat finishes", need: "Needs you", error: "Something fails" };
function slider(key, label, value, change, hear) {
  const input = el("input");
  Object.assign(input, { type: "range", min: 0, max: 100, value, oninput: () => change(Number(input.value)), onchange: hear });
  input.dataset.key = key;
  input.setAttribute("aria-label", label);
  return input;
}
/** One sound: click its name to hear it, slide it to change how loud it is, or turn it off. */
function level(name) {
  const text = t(HEARD[name]), hear = () => sound.tell(name, { test: true }), play = button(text, "sample", hear);
  const set = value => { sound.setLevel(name, value); paint(); }, bar = slider(`nivel ${name}`, t("Volume of “{0}”", text), sound.level(name), set, hear);
  let before = 50;
  const off = tool("loud", "", () => { const now = sound.level(name); if (now) before = now; set(now ? 0 : before); if (!now) hear(); });
  off.classList.add("mute");
  off.dataset.key = `calla ${name}`;
  play.dataset.key = `son ${name}`;
  const paint = () => {
    const on = sound.level(name) > 0, label = on ? t("Turn off “{0}”", text) : t("Turn on “{0}”", text);
    bar.value = sound.level(name);
    off.replaceChildren(icon(on ? "loud" : "mute"));
    off.title = label;
    off.setAttribute("aria-label", label);
    row.classList.toggle("off", !on);
  };
  const row = el("div", "level", play, bar, off);
  paint();
  return row;
}
function earSettings() {
  const reset = button(t("Put them back as they came"), "", () => { remember("levels", recall("levels", []).filter(([name]) => name === "click")); redraw("page"); });
  reset.dataset.key = "niveles";
  return el("div", "ear", el("label", "", t("Volume"), slider("volume", t("Volume"), sound.volume, v => sound.turn(v), () => sound.tell("arrive", { test: true }))),
    el("p", "", t("Each one has its own volume. Click its name to hear it, or the speaker to turn it off.")), el("div", "levels", Object.keys(HEARD).map(level)), el("div", "actions", reset));
}
function earSwitch() {
  const input = toggle(t("Hear your sessions"), sound.ear);
  input.onchange = () => { sound.listen(input.checked); redraw("page"); };
  return input;
}
function soundSwitch() {
  const input = toggle(t("Sounds"), sound.on);
  input.onchange = () => { sound.set(input.checked); redraw("page"); };
  return input;
}
function settings() {
  const s = board.settings, notify = "Notification" in window ? Notification.permission : "unsupported";
  const alerts = notify === "granted" ? el("p", "", t("On")) : notify === "default" ? button(t("Turn on"), "", async () => { await Notification.requestPermission(); redraw("page"); listen(); }) : el("p", "", t("Blocked"));
  return el("div", "sheet", el("h2", "", s.ready ? t("Settings") : t("Set up Faro")), !s.ready && el("p", "", t("Everything here is optional, and you can change it later in Settings.")),
    setting(t("Language"), t("The language of Faro. What Claude writes stays as it is."), languages()),
    setting(t("Notifications"), notify === "denied" ? t("They are blocked for this page. Change that in the browser permissions, to the left of the address.") : t("Tells you when a session needs you. If no Faro window is open, the system shows the notification."), alerts),
    setting(t("Sounds"), t("A soft tap when you click."), soundSwitch(), sound.on && el("div", "ear", el("label", "", t("Volume"), slider("clics", t("Volume of the clicks"), sound.level("click"), v => sound.setLevel("click", v), () => sound.play("tap"))))),
    setting(t("Hear your sessions"), t("In Status, everything they do has its own sound, and each chat its own pitch. On the other pages you only hear when one finishes or needs you."), earSwitch(), sound.ear && earSettings()),
    s.autostart !== null && setting(t("Start at login"), t("Faro starts with your computer, without opening any window."), toggle(t("Start at login"), s.autostart, "autostart")),
    setting(t("Answer from Faro"), t("Permissions and multiple-choice questions, without going to Claude. Adds a block to your Claude Code settings; turning it off removes it."), toggle(t("Answer from Faro"), s.bridge, "bridge"),
      el("details", "", el("summary", "", t("See the block that goes in {0}", s.file)), el("pre", "", s.preview))),
    setting(t("List what is left to decide"), t("Asks your agents to end with the decisions they need from you, and the Panel gathers them all. Adds a block to your CLAUDE.md, for the sessions you start from then on; turning it off removes it."), toggle(t("List what is left to decide"), s.rules, "rules"),
      el("details", "", el("summary", "", t("See the block that goes in {0}", s.rulesFile)), el("pre", "", s.rulesText))),
    setting(t("View on your phone"), t("Your projects and your stats on your phone, look but don’t touch. Works when both are on the same network."), toggle(t("View on your phone"), s.mobile.on, "mobile"), s.mobile.on && phone(s.mobile)),
    setting(t("Use it as an app"), t("With its own window and icon. In Chrome: menu, Cast, save and share, Install. In Safari: File, Add to Dock.")),
    !s.ready && el("div", "actions start", button(t("Start"), "main", async () => { if (await act("ready")) { go("panel"); } })));
}
function phone(m) {
  if (m.state === "newNetwork") return el("div", "", el("p", "", t("You are on another network, so it is off here.")), el("div", "actions", button(t("Turn on for this network"), "", () => act("mobile", { on: true }))));
  if (m.state === "noNetwork") return el("p", "", t("Network not recognised. It needs Wi-Fi or a cable and, for now, a Mac."));
  if (m.state === "failed") return el("p", "", t("Could not turn it on: {0}.", m.reason));
  if (!m.code) return el("p", "", t("One moment…"));
  const ns = "http://www.w3.org/2000/svg", svg = document.createElementNS(ns, "svg"), path = document.createElementNS(ns, "path"), ip = el("input");
  svg.setAttribute("viewBox", `0 0 ${m.code.size} ${m.code.size}`);
  svg.setAttribute("shape-rendering", "crispEdges");
  svg.setAttribute("role", "img");
  svg.setAttribute("aria-label", t("QR code to open Faro on your phone"));
  path.setAttribute("d", m.code.path);
  svg.append(path);
  ip.type = "checkbox";
  ip.checked = m.ip;
  ip.dataset.key = "ip";
  ip.onchange = () => act("mobileIP", { on: ip.checked });
  return el("div", "phone", svg, el("div", "", el("p", "", t("Scan it with your camera. Then you can add the page to your home screen.")),
    el("p", "", t("It is not encrypted: use it at home, not on shared networks. Anyone with the code can look.")),
    el("label", "", ip, t("It won’t open: use the IP address")), button(t("Change the code"), "", () => act("mobileKey"))));
}

for (const b of document.querySelectorAll("[data-icon]")) b.prepend(icon(b.dataset.icon));
document.querySelector("[data-view=panel]").append(badge);
$("fold").onclick = () => { const on = !document.body.classList.contains("folded"); remember("folded", on); fold(on); };
for (const b of document.querySelectorAll("[data-view]")) b.onclick = () => { if (board) go(b.dataset.view, null); };
// At the end of the click's path: if something stopped it, like dropping a box, there is no sound.
addEventListener("click", e => { const name = voice(e.target); if (name) sound.play(name); });
addEventListener("compositionstart", () => { composing = true; });
addEventListener("compositionend", () => { composing = false; });
addEventListener("keydown", e => {
  if (asking()) return;
  if ((e.metaKey || e.ctrlKey) && e.key === "k") { e.preventDefault(); openFinder(); }
  if (e.key.toLowerCase() === "n" && !e.metaKey && !e.ctrlKey && !e.altKey && !finder.open && !pad.open && !e.target.matches?.("input:not([type=checkbox], [type=radio], [type=range]), textarea, select")) { e.preventDefault(); jot(); }
  if (view === "answer" && e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); reply.send(); }
  if (view === "answer" && e.key === "Escape" && !finder.open && !pad.open) { if (e.target.matches?.("textarea")) e.target.blur(); else go(...from); }
  if (e.key === "Escape" && view === "status" && board && !finder.open && !document.fullscreenElement && !pad.open && !e.target.matches?.("input, textarea, select")) selected ? go("status", null) : go("panel");
});
translatePage();
fold(recall("folded", false));
tick();
if (key) listen(); else locked();
