import { setLang, t, translatePage } from "./i18n.js";
import { $, bar, count, el, lane, legend, status, steps } from "./common.js";

const HOURS = 3;
let data = null, view = "projects", open = null, last = "";

function more(s) {
  const remote = /^https:\/\/claude\.ai\/code\/\w+$/.test(s.remote ?? ""), go = el("a", "go", s.state === "need" ? t("Answer in Claude") : t("Open in Claude"));
  if (remote) go.href = s.remote;
  return el("div", "more",
    s.steps.length > 0 && [el("h3", "", t("Steps")), steps(s)],
    s.agents.length > 0 && [el("h3", "", t("Subagents")), s.agents.map(a => el("p", "", a.name))],
    remote ? go : el("p", "", t("To open it here, connect it to Remote Control on your computer.")));
}
function cell(s) {
  const on = open === s.id, button = el("button", "", el("div", "title", s.title), el("div", "text", s.text), bar(s), status(s, data.now));
  button.setAttribute("aria-expanded", on);
  button.dataset.id = s.id;
  button.onclick = () => { open = on ? null : s.id; draw(s.id); };
  return el("article", `cell is-${s.state}${s.state === "need" ? " hot" : ""}${on ? " open" : ""}`, button, on && more(s));
}
function row(s, project) {
  const button = el("button", "row", el("div", "title", s.title), el("small", "", project, s.state === "need" && el("b", "", t("Needs you"))), lane(s, data.now, HOURS));
  button.onclick = () => { view = "projects"; open = s.id; draw(s.id); document.querySelector(".cell.open")?.scrollIntoView({ block: "center" }); };
  return button;
}

function draw(focus) {
  const all = data.projects.flatMap(p => p.cards), c = count(all), main = $("main");
  $("count").textContent = c.total;
  $("need").textContent = c.text;
  $("need").className = c.waiting ? "on" : "";
  for (const id of ["projects", "timeline"]) $(id).setAttribute("aria-pressed", view === id);
  if (!all.length) return main.replaceChildren(el("p", "empty", t("No recent sessions on your computer.")));
  if (view === "projects") main.replaceChildren(...data.projects.map(p => el("section", "", el("h2", "", p.name), p.cards.map(cell))));
  else main.replaceChildren(el("div", "lanes", el("div", "hours", el("span", "", t("{0} h ago", HOURS)), el("span", "", t("Now"))), data.projects.flatMap(p => p.cards.map(s => row(s, p.name))), legend()));
  if (focus) [...main.querySelectorAll("button")].find(b => b.dataset.id === focus)?.focus({ preventScroll: true });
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
    const now = JSON.stringify(data.projects) + Math.floor(data.now / 60_000) + view;
    if (now !== last) { last = now; draw(document.activeElement?.dataset?.id); }
  } catch {
    document.body.classList.add("stale");
    $("need").className = "";
    $("need").textContent = t("No connection. Is the computer on and on the same network?");
    last = "";
  }
}
for (const id of ["projects", "timeline"]) $(id).onclick = () => { view = id; scrollTo(0, 0); if (data) draw(); };
translatePage();
document.addEventListener("visibilitychange", load);
load();
setInterval(load, 3000);
