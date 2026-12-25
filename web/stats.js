import { getLang, t } from "./i18n.js";
import { amount, el, icon } from "./common.js";
import { machinePart } from "./machine.js";
import { recall, remember } from "./memory.js";

// Stats: everything you have done with Claude, day by day, and your projects side by side. The central does the counting.
// One rule for colour: orange, the light of the lighthouse, is everything together. Each project has its own, always the same one.

const make = (tag, attributes = {}, ...inside) => { const n = document.createElementNS("http://www.w3.org/2000/svg", tag); for (const k in attributes) n.setAttribute(k, attributes[k]); n.append(...inside); return n; };
const sum = (list, f) => list.reduce((n, x) => n + f(x), 0), total = table => Object.values(table).reduce((n, v) => n + v, 0);
const written = r => Object.values(r.langs).reduce((n, [more]) => n + more, 0), removed = r => Object.values(r.langs).reduce((n, [, less]) => n + less, 0);
const RANGES = [7, 30, 90, 365], TONES = 7;
const METRICS = {
  minutes: ["Time at work", r => r.minutes, m => span(m)],
  asks: ["Your messages", r => r.asks, n => number(n)],
  lines: ["Lines written", written, n => number(n)],
  tokens: ["Tokens", r => total(r.tokens), n => amount(n)]
};
const KINDS = { write: "Writes", run: "Runs", look: "Reads", web: "Browses", apps: "Your apps", team: "Its team" };

// Dates and numbers

const number = n => Math.round(n).toLocaleString(getLang());
const whole = n => n.toLocaleString(getLang(), { style: "percent", maximumFractionDigits: 0 }), percent = n => n > 0 && n < 0.01 ? `<${whole(0.01)}` : whole(n);
function span(minutes) {
  const m = Math.round(minutes), h = Math.floor(m / 60);
  return m < 60 ? `${m} min` : h >= 100 || m % 60 === 0 ? `${number(Math.round(m / 60))} h` : `${h} h ${m % 60} min`;
}
const dateOf = day => { const [y, m, d] = day.split("-").map(Number); return new Date(y, m - 1, d, 12); };
const dayOf = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const back = (day, n) => { const d = dateOf(day); d.setDate(d.getDate() - n); return dayOf(d); };
const said = (day, options = { weekday: "long", day: "numeric", month: "long" }) => dateOf(day).toLocaleDateString(getLang(), options);
const brief = day => said(day, { day: "numeric", month: "short" });
const capital = text => text.charAt(0).toUpperCase() + text.slice(1);
const hourOf = h => `${String(h % 24).padStart(2, "0")}:00`;
/** Monday first. */
const weekday = day => (dateOf(day).getDay() + 6) % 7;
const daysFrom = (from, to) => { const out = []; for (let d = from; d <= to; d = back(d, -1)) out.push(d); return out; };
/** Where to put the lines of an axis, at round numbers. */
function ticks(max, metric) {
  if (!max) return [1];
  const steps = metric === "minutes" ? [1, 2, 5, 10, 15, 30, 60, 120, 180, 300, 600, 1200, 1800, 3000, 6000, 12000] : Array.from({ length: 11 }, (_, i) => [1, 2, 5].map(n => n * 10 ** i)).flat();
  const step = steps.find(s => max / s <= 4) ?? max / 4;
  return Array.from({ length: Math.ceil(max / step) }, (_, i) => (i + 1) * step);
}

export function statsPage({ load, machine, open: openChat }) {
  let data = null, tones = new Map(), [range, metric] = recall("stats", [30, "minutes"]), day = null, only = null, order = "minutes", asked = 0, drawn = "", failed = false;
  if (!RANGES.includes(range)) range = 30;
  if (!Object.hasOwn(METRICS, metric)) metric = "minutes";
  const root = el("div", "stats"), tip = el("div", "tip");
  tip.hidden = true;

  // What each mark is worth, on hovering over it

  function hint(node, title, lines = []) { node.hint = [title, lines]; return node; }
  function follow(e) {
    let n = e.target;
    while (n && n !== root && !n.hint) n = n.parentNode;
    if (!n?.hint) { tip.hidden = true; return; }
    if (tip.of !== n) {
      const [title, lines] = n.hint;
      tip.of = n;
      tip.replaceChildren(el("b", "", title), ...lines.map(([label, value, tone]) => el("div", "", el("span", "", tone && el("i", `dot ${tone}`), label), el("span", "", value))));
    }
    tip.hidden = false;
    tip.style.left = `${Math.max(6, Math.min(e.clientX + 14, innerWidth - tip.offsetWidth - 8))}px`;
    tip.style.top = `${e.clientY + 18 + tip.offsetHeight > innerHeight ? e.clientY - tip.offsetHeight - 12 : e.clientY + 18}px`;
  }
  root.onpointermove = follow;
  root.onpointerleave = () => { tip.hidden = true; };

  // What is counted

  const mine = rows => only ? rows.filter(r => r.project === only) : rows;
  const window = () => day ? [day, day] : [back(data.today, range - 1), data.today];
  const within = ([from, to]) => data.rows.filter(r => r.day >= from && r.day <= to);
  const tone = project => tones.get(project) ?? "other";
  const big = () => [...tones.keys()];
  /** The seven you have spent the most time on have a colour, in the order they arrived. The others share a grey. */
  function paint() {
    const time = new Map(), first = new Map();
    for (const r of data.rows) { time.set(r.project, (time.get(r.project) ?? 0) + r.minutes); if (!first.has(r.project)) first.set(r.project, r.day); }
    const top = [...time].sort((a, b) => b[1] - a[1]).slice(0, TONES).map(([p]) => p).sort((a, b) => first.get(a) < first.get(b) ? -1 : first.get(a) > first.get(b) ? 1 : a < b ? -1 : 1);
    tones = new Map(top.map((p, i) => [p, `tone${i + 1}`]));
  }
  const computer = machinePart({ load: machine, hint, tone, open: openChat });
  const pick = project => { only = only === project ? null : project; draw(); };
  const chosen = () => only ? tone(only) : "light";
  const button = (text, on, action, name) => { const b = el("button", "", text); b.type = "button"; b.setAttribute("aria-pressed", on); b.dataset.key = name; b.onclick = action; return b; };
  const projectButton = (project, ...more) => { const b = button([el("i", `dot ${tone(project)}`), el("span", "cut", project), ...more], only === project, () => pick(project), `p ${project}`); b.title = only === project ? t("See all projects") : t("See only {0}", project); return b; };
  const part = (cls, title, note, ...inside) => el("section", cls, el("h3", "", title), note && el("p", "soft", note), inside);

  function filters() {
    const set = (r, m) => { range = r; metric = m; remember("stats", [range, metric]); draw(); };
    return el("header", "", el("h2", "", t("Stats")),
      el("div", "choice", RANGES.map(r => button(r === 365 ? t("Year") : t("{0} days", r), !day && r === range, () => { day = null; set(r, metric); }, `r${r}`))),
      el("div", "choice", Object.entries(METRICS).map(([name, [label]]) => button(t(label), name === metric, () => set(range, name), `m${name}`))),
      day && chip(capital(said(day)), () => { day = null; draw(); }), only && chip([el("i", `dot ${tone(only)}`), only], () => pick(only)));
  }
  function chip(text, action) { const b = el("button", "chip", text, icon("close")); b.type = "button"; b.title = t("Remove this filter"); b.onclick = action; return b; }

  // Headline numbers

  function figures(rows, before) {
    const days = new Set(rows.filter(r => r.minutes).map(r => r.day)).size, all = new Set(mine(data.rows).filter(r => r.minutes).map(r => r.day));
    let streak = 0;
    for (let d = all.has(data.today) ? data.today : back(data.today, 1); all.has(d); d = back(d, 1)) streak++;
    const compare = f => {
      if (!before) return null;
      const now = sum(rows, f), then = sum(before, f);
      if (!then || !now) return null;
      const change = now / then - 1;
      return Math.abs(change) < 0.03 ? t("same as before") : change > 3 ? t("{0} times what it was", number(now / then)) : `${change > 0 ? "+" : "−"}${whole(Math.abs(change))}`;
    };
    const one = (label, value, note, title) => { const n = el("div", "", el("span", "", label), el("b", "", value), el("small", "", note || " ")); if (title) n.title = title; return n; };
    return el("div", "figures",
      one(t("Time at work"), span(sum(rows, r => r.minutes)), compare(r => r.minutes), t("Adding up every chat: two chats for one minute are two minutes.")),
      one(t("Your messages"), number(sum(rows, r => r.asks)), compare(r => r.asks)),
      one(t("Lines written"), number(sum(rows, written)), compare(written)),
      one(t("Tokens"), amount(sum(rows, r => total(r.tokens))), compare(r => total(r.tokens)), t("Without counting what Claude reads again from its cache.")),
      day ? one(t("Chats"), number(new Set(rows.flatMap(r => r.chats)).size)) : one(t("Days in a row"), number(streak), t("{0} active days out of {1}", days, range)));
  }

  // The year, day by day

  function year() {
    const of = METRICS[metric][1], show = METRICS[metric][2], sums = new Map(), first = back(data.today, 364 + weekday(data.today) - (weekday(data.today) > 0 ? 1 : 0)), start = back(first, weekday(first));
    for (const r of mine(data.rows)) sums.set(r.day, (sums.get(r.day) ?? 0) + of(r));
    const days = daysFrom(start, data.today), values = days.map(d => sums.get(d) ?? 0).filter(Boolean).sort((a, b) => a - b), at = q => values[Math.floor((values.length - 1) * q)] ?? 0, steps = [at(0.25), at(0.5), at(0.8)];
    const [from, to] = window(), months = el("div", "months"), grid = el("div", "grid", days.map(d => {
      const v = sums.get(d) ?? 0, cell = el("i", `${v ? `n${1 + steps.filter(s => v > s).length}` : ""}${d < from || d > to ? " out" : ""}${d === day ? " on" : ""}`);
      cell.day = d;
      return hint(cell, capital(said(d)), [[t(METRICS[metric][0]), v ? show(v) : t("Nothing")]]);
    })), weeks = Math.ceil(days.length / 7);
    grid.style.setProperty("--weeks", weeks);
    months.style.setProperty("--weeks", weeks);
    let last = "";
    for (let w = 0; w < weeks - 1; w++) {
      const name = said(days[w * 7], { month: "short" });
      if (name === last) continue;
      // The first one, if it is about to end, would run into the next.
      if (last || said(days[Math.min(21, days.length - 1)], { month: "short" }) === name) { const m = el("span", "", capital(name.replace(".", ""))); m.style.gridColumn = `${w + 1} / span 3`; months.append(m); }
      last = name;
    }
    grid.onclick = e => { if (!e.target.day) return; day = day === e.target.day ? null : e.target.day; draw(); };
    const active = values.length, best = days.reduce((a, b) => (sums.get(b) ?? 0) > (sums.get(a) ?? 0) ? b : a);
    return part(`year ${chosen()}`, t("Your year"), active ? t("{0} days with Claude. The best one, {1}. Click a day to see only that one.", active, said(best, { day: "numeric", month: "long" })) : t("Nothing yet."),
      el("div", "map53", months, el("div", "names", [0, 2, 4].map(n => { const s = el("span", "", said(back("2024-01-01", -n), { weekday: "short" })); s.style.gridRow = n + 1; return s; })), grid),
      el("div", "scale", t("Less"), [0, 1, 2, 3, 4].map(n => el("i", n ? `n${n}` : "")), t("More")));
  }

  // The lighthouse of your day: one ray per hour, as long as what was done in it.

  function lighthouse(rows) {
    const hours = Array.from({ length: 24 }, (_, h) => sum(rows, r => r.hours[h])), top = Math.max(...hours, 1), best = hours.indexOf(top), C = 200, IN = 56, OUT = 166, all = sum(hours, n => n);
    const at = (angle, r) => `${(C + Math.sin(angle) * r).toFixed(2)} ${(C - Math.cos(angle) * r).toFixed(2)}`, turn = h => h / 24 * 2 * Math.PI;
    const wedge = (h, r, gap = 0.02) => { const a = turn(h) + gap, b = turn(h + 1) - gap; return `M${at(a, IN)}L${at(a, r)}A${r} ${r} 0 0 1 ${at(b, r)}L${at(b, IN)}A${IN} ${IN} 0 0 0 ${at(a, IN)}z`; };
    const beam = make("path", { class: "sweep", d: `M${C} ${C}L${at(turn(-0.55), 190)}A190 190 0 0 1 ${at(turn(0.55), 190)}z` });
    const rays = hours.map((n, h) => {
      // It is the area that you see, so the area is what is in proportion.
      const r = Math.sqrt(IN ** 2 + (OUT ** 2 - IN ** 2) * n / top), g = make("g", { class: `ray${h === best && all ? " best" : ""}` }, make("path", { class: "room", d: wedge(h, 190, 0) }), make("path", { class: "lit", d: n ? wedge(h, Math.max(r, IN + 3)) : "" }));
      g.style.setProperty("--i", h);
      hint(g, `${hourOf(h)} – ${hourOf(h + 1)}`, [[t("Time at work"), n ? span(n) : t("Nothing")], ...n ? [[t("Out of the total"), percent(n / all)]] : []]);
      g.onpointerenter = () => { svg.style.setProperty("--turn", `${(h + 0.5) * 15}deg`); };
      return g;
    });
    const marks = [0, 6, 12, 18].map(h => { const [x, y] = at(turn(h), 179).split(" "), n = make("text", { x, y }); n.textContent = String(h).padStart(2, "0"); return n; });
    const tower = make("svg", { x: 178, y: 158, width: 44, height: 84, viewBox: "156 74 200 384" }, make("path", { class: "body", d: "M206 214h100l28 206H178zM196 184h120v22H196zM256 78l50 42H206zM160 432h192v24H160z" }), make("path", { class: "bands", d: "M199 266h114l6 44H193zM188 354h136l6 44H182z" }), make("path", { class: "lamp", d: "M216 128h80v48h-80z" }));
    const svg = make("svg", { viewBox: "0 0 400 400", class: `night ${chosen()}`, role: "img", "aria-label": t("Time at work, by hour of the day") }, make("circle", { class: "sky", cx: C, cy: C, r: 196 }), beam, ...rays, make("circle", { class: "rock", cx: C, cy: C, r: IN - 5 }), tower, ...marks);
    const rest = `${((best < 0 ? 0 : best) + 0.5) * 15}deg`;
    svg.style.setProperty("--turn", rest);
    svg.onpointerleave = () => svg.style.setProperty("--turn", rest);
    const night = sum(hours.slice(0, 6), n => n) / (all || 1), early = sum(hours.slice(6, 12), n => n) / (all || 1);
    return part("clock", t("The lighthouse of your day"), all ? t("It shines brightest from {0} to {1}.", hourOf(best), hourOf(best + 1)) + " " + (night > 0.2 ? t("And it does not go out at night: {0} is after midnight.", percent(night)) : early > 0.45 ? t("You are a morning person.") : t("At night it rests: {0} is after midnight.", percent(night))) : t("Nothing in these dates."), svg);
  }

  // How it has gone: each column, a day (or an hour, or a week), and each colour a project

  function buckets(rows) {
    const [from, to] = window(), of = METRICS[metric][1];
    if (day) return Array.from({ length: 24 }, (_, h) => ({ title: `${hourOf(h)} – ${hourOf(h + 1)}`, label: h % 6 ? "" : hourOf(h), rows: rows.map(r => [r.project, r.hours[h]]) }));
    const days = daysFrom(from, to), by = new Map(days.map(d => [d, []]));
    for (const r of rows) by.get(r.day)?.push([r.project, of(r)]);
    if (range < 365) { const each = { 7: 1, 30: 7, 90: 14 }[range]; return days.map((d, i) => ({ day: d, title: capital(said(d)), label: (days.length - 1 - i) % each ? "" : range === 7 ? said(d, { weekday: "short" }) : brief(d), rows: by.get(d) })); }
    const out = [];
    for (let end = days.length; end > 0; end -= 7) { const week = days.slice(Math.max(0, end - 7), end); out.unshift({ title: t("From {0} to {1}", brief(week[0]), brief(week.at(-1))), label: out.length % 8 ? "" : brief(week.at(-1)), rows: week.flatMap(d => by.get(d)) }); }
    return out;
  }
  function columns(rows) {
    const how = day ? "minutes" : metric, show = METRICS[how][2], list = buckets(rows).map(b => {
      const sums = new Map();
      for (const [p, v] of b.rows) { const name = tones.has(p) || p === only ? p : null; if (v) sums.set(name, (sums.get(name) ?? 0) + v); }
      return { ...b, sums: [...big(), ...only && !tones.has(only) ? [only] : [], null].filter(p => sums.has(p)).map(p => [p, sums.get(p)]) };
    }), max = Math.max(...list.map(b => sum(b.sums, ([, v]) => v))), lines = ticks(max, how), top = lines.at(-1), used = new Set(list.flatMap(b => b.sums.map(([p]) => p)));
    const chart = el("div", "columns", lines.map(v => { const n = el("span", "line", show(v)); n.style.bottom = `${v / top * 100}%`; return n; }), el("div", "bars", list.map(b => {
      const all = sum(b.sums, ([, v]) => v), stack = el("div", "stack", b.sums.map(([p, v]) => { const i = el("i", p ? tone(p) : "other"); i.style.flexGrow = v; return i; }).reverse());
      stack.style.height = `${all / top * 100}%`;
      const n = hint(el("div", b.day ? "can" : "", stack, b.label && el("small", "", b.label)), b.title, all ? [...b.sums.length > 1 ? [[t("In total"), show(all)]] : [], ...[...b.sums].sort((a, z) => z[1] - a[1]).map(([p, v]) => [p ?? t("The rest"), show(v), p ? tone(p) : "other"])] : [[t("Nothing"), ""]]);
      if (b.day) n.onclick = () => { day = b.day; draw(); };
      return n;
    })));
    const best = list.reduce((a, b) => sum(b.sums, ([, v]) => v) > sum(a.sums, ([, v]) => v) ? b : a);
    return part("flow", day ? t("Hour by hour") : range === 365 ? t("Week by week") : t("Day by day"), max ? t("{0}, by project. The most: {1}, {2}.", t(METRICS[how][0]), show(max), best.day ? said(best.day) : range === 365 && !day ? best.title.charAt(0).toLowerCase() + best.title.slice(1) : best.title) : t("Nothing in these dates."), chart,
      el("div", "keys", big().filter(p => used.has(p)).map(p => projectButton(p)), used.has(null) && el("span", "", el("i", "dot other"), t("The rest"))));
  }

  // Projects, side by side

  function gather(rows) {
    const out = new Map();
    for (const r of rows) {
      const p = out.get(r.project) ?? { project: r.project, minutes: 0, asks: 0, lines: 0, less: 0, tokens: 0, errors: 0, chats: new Set(), acts: {}, langs: {}, days: new Map() };
      out.set(r.project, p);
      for (const [k, v] of [["minutes", r.minutes], ["asks", r.asks], ["lines", written(r)], ["less", removed(r)], ["tokens", total(r.tokens)], ["errors", r.errors]]) p[k] += v;
      for (const c of r.chats) p.chats.add(c);
      for (const [k, v] of Object.entries(r.acts)) p.acts[k] = (p.acts[k] ?? 0) + v;
      for (const [k, [v]] of Object.entries(r.langs)) p.langs[k] = (p.langs[k] ?? 0) + v;
      p.days.set(r.day, (p.days.get(r.day) ?? 0) + r.minutes);
    }
    for (const p of out.values()) { p.each = p.asks ? p.minutes / p.asks : 0; p.did = total(p.acts); p.slips = p.did ? p.errors / p.did : 0; p.lang = Object.entries(p.langs).filter(([k]) => k !== "Other").sort((a, b) => b[1] - a[1])[0]?.[0] ?? ""; }
    return [...out.values()].filter(p => p.minutes);
  }
  function spark(p) {
    const [from, to] = window(), days = daysFrom(from, to), n = Math.min(days.length, 30), size = days.length / n, points = Array.from({ length: n }, (_, i) => sum(days.slice(Math.floor(i * size), Math.floor((i + 1) * size)), d => p.days.get(d) ?? 0)), top = Math.max(...points, 1);
    const line = points.map((v, i) => `${n > 1 ? i / (n - 1) * 100 : 50} ${(22 - v / top * 20).toFixed(1)}`).join("L");
    return make("svg", { viewBox: "0 0 100 24", preserveAspectRatio: "none", class: `spark ${tone(p.project)}`, "aria-hidden": "true" }, make("path", { class: "area", d: `M0 23L${line}L100 23z` }), make("path", { class: "line", d: `M${line}` }));
  }
  function compare(list) {
    const heads = [["project", t("Project")], ["minutes", t("Time at work")], [null, day ? "" : t("Along the way")], ["asks", t("Your messages"), t("What you have written to it")], ["each", t("Work per message"), t("How long it goes on by itself for each thing you ask")], ["lines", t("Lines")], ["slips", t("Stumbles"), t("Out of everything it does, how much ends in an error. It usually sorts them out by itself")], ["lang", t("Above all, in")]];
    const sorted = [...list].sort((a, b) => typeof a[order] === "string" ? a[order] < b[order] ? -1 : 1 : b[order] - a[order]), top = Math.max(...list.map(p => p.minutes), 1);
    return part("compare", t("Your projects, side by side"), list.length > 1 ? facts(list) : null, el("div", "across", el("table", "", el("thead", "", el("tr", "", heads.map(([name, label, title]) => {
      const th = el("th", name && !["project", "minutes", "lang"].includes(name) ? "n" : "");
      if (!name) { th.append(label); return th; }
      const b = button(label, order === name, () => { order = name; draw(); }, `o${name}`);
      if (title) b.title = title;
      if (order === name) th.setAttribute("aria-sort", ["project", "lang"].includes(name) ? "ascending" : "descending");
      th.append(b);
      return th;
    }))), el("tbody", "", sorted.map(p => {
      const bar = el("i", `bar1 ${tone(p.project)}`);
      bar.style.width = `${Math.max(1, p.minutes / top * 100)}%`;
      return el("tr", only && only !== p.project ? "dim" : "", el("td", "", projectButton(p.project)), el("td", "time", el("div", "", el("span", "rail", bar), el("span", "", span(p.minutes)))), el("td", "", !day && spark(p)), el("td", "n", number(p.asks)), el("td", "n", p.asks ? span(p.each) : "–"),
        el("td", "n", p.lines || p.less ? [`+${number(p.lines)}`, el("span", "soft", ` −${number(p.less)}`)] : "–"), el("td", "n", percent(p.slips)), el("td", "", p.lang || "–"));
    })))));
  }
  /** What stands out on putting them side by side. */
  function facts(list) {
    const some = list.filter(p => p.asks >= 5), by = key => [...some].sort((a, b) => b[key] - a[key]);
    if (some.length < 2) return t("Click one to see only that one in the whole page.");
    const [far] = by("each"), near = by("each").at(-1), [clumsy] = by("slips");
    return [far.each >= near.each * 1.5 && t("In {0} it goes furthest on its own: {1} per message. In {2} you are more on top of it: {3}.", far.project, span(far.each), near.project, span(near.each)), clumsy.slips > 0.05 && t("Where it stumbles the most is {0}.", clumsy.project)].filter(Boolean).join(" ") || t("Click one to see only that one in the whole page.");
  }

  // What you ask and what it does with it

  function bubbles(list) {
    const some = list.filter(p => p.asks), log = (v, [a, b]) => (Math.log(v) - Math.log(a)) / (Math.log(b) - Math.log(a)) * 100;
    if (some.length < 2) return null;
    const room = f => { const v = some.map(f); return [Math.min(...v) / 1.9, Math.max(...v) * 2.1]; }, X = room(p => p.asks), Y = room(p => p.minutes), most = Math.max(...some.map(p => p.tokens), 1);
    const lines = make("svg", { viewBox: "0 0 100 100", preserveAspectRatio: "none", "aria-hidden": "true" }), names = [];
    for (const each of [1, 5, 25]) {
      const cut = [Math.max(X[0], Y[0] / each), Math.min(X[1], Y[1] / each)];
      if (cut[0] >= cut[1]) continue;
      const [x1, x2] = cut.map(x => log(x, X)), [y1, y2] = cut.map(x => log(x * each, Y));
      if (x2 - x1 < 25) continue;
      lines.append(make("path", { d: `M${x1} ${100 - y1}L${x2} ${100 - y2}` }));
      const n = el("small", x2 > 88 ? "end" : "", t("{0} per message", span(each)));
      n.style.left = `${x2}%`;
      n.style.bottom = `${y2}%`;
      names.push(n);
    }
    const axis = (R, show, side) => (side === "x" ? [1, 3, 10, 30, 100, 300, 1000, 3000, 10000] : [1, 5, 15, 60, 300, 1200, 6000, 30000]).filter(v => v > R[0] && v < R[1]).map(v => { const n = el("span", `tick ${side}`, show(v)); n.style[side === "x" ? "left" : "bottom"] = `${log(v, R)}%`; return n; });
    const dots = [...some].sort((a, b) => b.tokens - a.tokens).map(p => {
      const size = 12 + Math.sqrt(p.tokens / most) * 42, x = log(p.asks, X), b = el("button", `bubble ${tone(p.project)}${only && only !== p.project ? " dim" : ""}`, el("i"), el("span", "", p.project));
      b.type = "button";
      b.style.left = `${x}%`;
      b.style.bottom = `${log(p.minutes, Y)}%`;
      b.style.setProperty("--size", `${size}px`);
      b.onclick = () => pick(p.project);
      b.dataset.key = `b ${p.project}`;
      return hint(b, p.project, [[t("Your messages"), number(p.asks)], [t("Time at work"), span(p.minutes)], [t("Work per message"), span(p.each)], [t("Tokens"), amount(p.tokens)]]);
    });
    // The names, where they do not run into each other: next to it, on the other side, above or below.
    requestAnimationFrame(() => {
      const hits = (a, b) => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1, at = n => n.getBoundingClientRect(), taken = [], plot = dots[0].parentNode && at(dots[0].parentNode);
      if (!plot?.width) return;
      for (const d of dots) {
        const name = d.lastChild, others = dots.filter(o => o !== d).map(at), fits = () => { const r = at(name); return r.right < plot.right + 20 && r.left > plot.left && ![...others, ...taken].some(o => hits(r, o)); };
        for (const side of ["", "left", "above", "below", ""]) { d.classList.remove("left", "above", "below"); if (side) d.classList.add(side); if (fits()) break; }
        taken.push(at(name));
      }
      for (const n of names) n.hidden = [...taken, ...dots.map(at)].some(o => hits(at(n), o));
    });
    return part("ask-do", t("You ask, it does"), t("The higher up, the more it works for each message. The size is the tokens."), el("div", "plot", lines, names, axis(Y, v => span(v), "y"), axis(X, v => number(v), "x"), dots), el("p", "under soft", t("Your messages"), " →"));
  }

  // What each project is made of

  function matrix(list) {
    const some = [...list].sort((a, b) => b.minutes - a.minutes).filter(p => p.did >= 5).slice(0, 8);
    if (!some.length) return null;
    const top = Math.max(...some.flatMap(p => Object.values(p.acts).map(v => v / p.did)));
    return part("made", t("What each one is made of"), t("Out of everything Claude does in each project, how much is each thing."), el("div", "matrix", el("span"), Object.values(KINDS).map(k => el("small", "", t(k))), some.flatMap(p => {
      const best = Object.entries(p.acts).sort((a, b) => b[1] - a[1])[0][0], cls = only && only !== p.project ? " dim" : "";
      return [el("span", `cut${cls}`, p.project), ...Object.keys(KINDS).map(k => {
        const share = (p.acts[k] ?? 0) / p.did, i = el("i", tone(p.project));
        i.style.setProperty("--size", Math.sqrt(share / top));
        return hint(el("div", cls, share > 0 && i, k === best && el("small", "", percent(share))), p.project, [[t(KINDS[k]), percent(share)], [t("Times"), number(p.acts[k] ?? 0)]]);
      })];
    })));
  }

  // The week

  function week(rows) {
    const table = Array.from({ length: 7 }, () => Array(24).fill(0));
    for (const r of rows) r.hours.forEach((n, h) => { table[weekday(r.day)][h] += n; });
    const top = Math.max(...table.flat(), 1), days = table.map(d => sum(d, n => n)), all = sum(days, n => n), best = days.indexOf(Math.max(...days)), name = (n, how) => said(back("2024-01-01", -n), { weekday: how }), free = (days[5] + days[6]) / (all || 1);
    return part(`week ${chosen()}`, t("Your week"), all ? t("The strongest day is {0}. The weekend is {1} of it all.", name(best, "long"), percent(free)) : t("Nothing in these dates."), el("div", "punch", table.flatMap((hours, d) => [el("span", "", name(d, "short")), ...hours.map((n, h) => {
      const i = el("i");
      i.style.setProperty("--size", n ? Math.max(0.16, Math.sqrt(n / top)) : 0);
      return hint(el("div", "", i), `${capital(name(d, "long"))}, ${hourOf(h)}`, [[t("Time at work"), n ? span(n) : t("Nothing")]]);
    })]), el("span"), Array.from({ length: 24 }, (_, h) => el("small", "", h % 6 ? "" : hourOf(h)))));
  }

  // Models and languages

  function models(rows) {
    const [from, to] = window(), days = daysFrom(from, to), n = Math.min(days.length, 26), size = days.length / n, where = new Map(days.map((d, i) => [d, Math.min(n - 1, Math.floor(i / size))])), out = new Map();
    for (const r of rows) for (const [m, v] of Object.entries(r.tokens)) { const line = out.get(m) ?? Array(n).fill(0); line[where.get(r.day)] += v; out.set(m, line); }
    const list = [...out].map(([m, line]) => [m, line, sum(line, v => v)]).filter(([, , v]) => v).sort((a, b) => b[2] - a[2]).slice(0, 7), all = sum(list, ([, , v]) => v), top = Math.max(...list.flatMap(([, line]) => line), 1);
    if (!list.length) return null;
    return part("models", t("Who has done it"), t("Tokens of each model, along the way."), list.map(([m, line, v]) => hint(el("div", "model", el("span", "cut", m), el("div", "", line.map(x => { const i = el("i"); i.style.height = x ? `${Math.max(6, Math.sqrt(x / top) * 100)}%` : "1px"; return i; })), el("span", "", percent(v / all))), m, [[t("Tokens"), amount(v)], [t("Out of the total"), percent(v / all)]])));
  }
  function languages(rows) {
    const out = new Map();
    for (const r of rows) for (const [l, [more, less]] of Object.entries(r.langs)) { const s = out.get(l) ?? { more: 0, less: 0, by: new Map() }; s.more += more; s.less += less; s.by.set(r.project, (s.by.get(r.project) ?? 0) + more); out.set(l, s); }
    const list = [...out].filter(([l, s]) => l !== "Other" && s.more).sort((a, b) => b[1].more - a[1].more).slice(0, 8), top = list[0]?.[1].more;
    if (!list.length) return null;
    return part("langs", t("What it has written"), t("Lines added, by language and project."), list.map(([l, s]) => {
      const shares = [...s.by].filter(([, v]) => v).sort((a, b) => b[1] - a[1]), known = shares.filter(([p]) => tones.has(p)), rest = sum(shares.filter(([p]) => !tones.has(p)), ([, v]) => v);
      const stack = el("div", "", [...known.sort((a, b) => big().indexOf(a[0]) - big().indexOf(b[0])), ...rest ? [[null, rest]] : []].map(([p, v]) => { const i = el("i", p ? tone(p) : "other"); i.style.flexGrow = v; return i; }));
      stack.style.width = `${Math.max(0.6, s.more / top * 100)}%`;
      return hint(el("div", "lang", el("span", "cut", l), el("div", "rail", stack), el("span", "", number(s.more))), l, [[t("Lines written"), `+${number(s.more)}`], [t("Lines removed"), `−${number(s.less)}`], ...shares.slice(0, 5).map(([p, v]) => [p, number(v), tone(p)])]);
    }));
  }

  // Records

  function records(rows) {
    const days = new Map(), files = new Map(), [from, to] = window();
    for (const r of rows) { days.set(r.day, (days.get(r.day) ?? 0) + r.minutes); for (const [f, n] of Object.entries(r.files)) files.set(f, (files.get(f) ?? 0) + n); }
    const [best] = [...days].sort((a, b) => b[1] - a[1]), long = rows.reduce((a, b) => b.run > (a?.run ?? 0) ? b : a, null), [file] = [...files].sort((a, b) => b[1] - a[1]), words = sum(rows, r => r.words), lines = sum(rows, written), peak = Object.entries(data.peaks).filter(([d]) => d >= from && d <= to).sort((a, b) => b[1] - a[1])[0];
    const one = (value, text, note) => el("li", "", el("b", "", value), el("div", "", el("span", "", text), note && el("small", "cut", note)));
    // The Little Prince is about 17,000 words long, and a printed page holds some 50 lines.
    const books = words / 17_000;
    return part("records", t("Records"), null, el("ul", "",
      best && !day && one(span(best[1]), t("the busiest day"), capital(said(best[0]))),
      long?.run > 60_000 && one(span(long.run / 60_000), t("the longest stretch without needing you"), [long.runOf, long.project, !day && brief(long.day)].filter(Boolean).join(", ")),
      peak && peak[1] > 1 && !only && one(number(peak[1]), t("chats working at the same time"), !day && capital(said(peak[0]))),
      file?.[1] > 1 && one(`${number(file[1])}×`, t("the file it has gone back to the most"), file[0]),
      words > 0 && one(number(words), t("words you have written to it"), books >= 0.1 && t("Like {0} times The Little Prince", books.toLocaleString(getLang(), { maximumFractionDigits: 1 }))),
      lines >= 500 && one(number(lines / 50), t("pages, if you printed what it has written")),
    ));
  }
  /** The same, in figures: for whoever cannot see the colours, or wants to copy them. */
  function numbers(rows) {
    const days = [...rows].sort((a, b) => a.day < b.day ? 1 : a.day > b.day ? -1 : b.minutes - a.minutes).slice(0, 400);
    return el("details", "", el("summary", "", t("The figures, one by one")), el("div", "across", el("table", "", el("thead", "", el("tr", "", [t("Day"), t("Project"), t("Time at work"), t("Your messages"), t("Lines written"), t("Tokens"), t("Chats")].map((h, i) => el("th", i > 1 ? "n" : "", h)))),
      el("tbody", "", days.map(r => el("tr", "", el("td", "", r.day), el("td", "", r.project), [span(r.minutes), number(r.asks), number(written(r)), amount(total(r.tokens)), number(r.chats.length)].map(v => el("td", "n", v))))))));
  }

  function draw() {
    const open = root.querySelector("details")?.open, name = root.contains(document.activeElement) ? document.activeElement.dataset.key : null, at = root.parentNode?.scrollTop ?? 0;
    tip.hidden = true;
    tip.of = null;
    if (!data) { root.replaceChildren(el("p", "empty", failed ? t("Faro is not answering. Is it still running?") : t("Counting. The first time it reads everything Claude keeps, and it can take a few seconds…")), tip); return; }
    if (only && !data.rows.some(r => r.project === only)) only = null;
    computer.only(only);
    const [from, to] = window(), all = within([from, to]), rows = mine(all), list = gather(all), first = data.rows[0]?.day, long = day ? 1 : range, past = back(from, long);
    // It is only compared if that time was being counted too. One day against the one before says nothing.
    const before = !day && first <= past ? mine(within([past, back(from, 1)])) : null;
    if (!first) { root.replaceChildren(el("p", "empty", t("There is nothing to count yet. When you work with Claude Code, it will show up here.")), tip); return; }
    root.replaceChildren(filters(), figures(rows, before), computer.root, year(), el("div", "pair", lighthouse(rows), columns(rows)), list.length ? compare(list) : "",
      ...[[bubbles(list), matrix(list)], [!day && week(rows), models(rows)], [languages(rows), rows.length > 0 && records(rows)]].map(p => p.filter(Boolean)).filter(p => p.length).map(p => el("div", p.length > 1 ? "pair even" : "", p)),
      el("footer", "", numbers(rows), el("p", "soft", t("Counted on your computer from what Claude keeps on it, since {0}. Claude deletes old chats after a while; Faro keeps these figures.", said(first, { day: "numeric", month: "long", year: "numeric" })))), tip);
    if (open) root.querySelector("details").open = true;
    root.parentNode?.scrollTo(0, at);
    if (name) [...root.querySelectorAll("[data-key]")].find(n => n.dataset.key === name)?.focus({ preventScroll: true });
  }
  async function refresh() {
    asked = Date.now();
    try {
      const next = await load(), signature = JSON.stringify(next);
      failed = false;
      if (signature === drawn) return;
      drawn = signature;
      data = next;
      paint();
      if (root.isConnected) draw();
    } catch { failed = true; if (!data && root.isConnected) draw(); }
  }
  return {
    mount() { draw(); refresh(); setTimeout(computer.look); return root; },
    /** While you are looking, once a minute. */
    update() { if (Date.now() - asked > 60_000) refresh(); },
    /** On changing language. */
    draw() { draw(); computer.draw(); }
  };
}
